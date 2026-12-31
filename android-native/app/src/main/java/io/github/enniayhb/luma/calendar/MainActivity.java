package io.github.enniayhb.luma.calendar;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.View;
import android.graphics.Color;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginCall;
import com.getcapacitor.JSObject;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Arrays;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private PluginCall pendingAuthorization;
    private Account pendingAccount;
    private boolean silentAuthorization;
    private Boolean lastImeVisible = null;
    private static final String APPEARANCE_PREFS = "luma_appearance";
    private static final String SESSION_PREFS = "luma_google_session";
    private SharedPreferences sessionPrefs() { return getSharedPreferences(SESSION_PREFS, MODE_PRIVATE); }
    private static final List<Scope> SCOPES = Arrays.asList(
        new Scope("https://www.googleapis.com/auth/calendar.calendarlist.readonly"),
        new Scope("https://www.googleapis.com/auth/calendar.events.readonly")
    );

    private static final List<Scope> WRITE_SCOPES = Arrays.asList(
        SCOPES.get(0), new Scope("https://www.googleapis.com/auth/calendar.events")
    );

    private final ActivityResultLauncher<Intent> accountPicker =
        registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), this::onAccountPicked);
    private final ActivityResultLauncher<IntentSenderRequest> consentPicker =
        registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::onConsentResult);

    @Override public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(LumaGooglePlugin.class);
        super.onCreate(savedInstanceState);
        // Present the same surface from native launch through the WebView's first paint.
        boolean systemDark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int launchColor = getSharedPreferences(APPEARANCE_PREFS, MODE_PRIVATE)
            .getInt("color", Color.parseColor(systemDark ? "#242329" : "#F7F5F1"));
        getWindow().getDecorView().setBackgroundColor(launchColor);
        getBridge().getWebView().setBackgroundColor(launchColor);
        if (getBridge().getWebView().getParent() instanceof View) ((View) getBridge().getWebView().getParent()).setBackgroundColor(launchColor);
        getBridge().getWebView().getSettings().setSupportZoom(false);
        getBridge().getWebView().getSettings().setBuiltInZoomControls(false);
        getBridge().getWebView().getSettings().setDisplayZoomControls(false);
        // Capacitor's default edge-to-edge margin handler omits the IME insets.
        // Resize the WebView to the visible area, including the on-screen keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(getBridge().getWebView(), (v, windowInsets) -> {
            Insets system = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime());
            if (lastImeVisible == null || lastImeVisible != imeVisible) {
                lastImeVisible = imeVisible;
                v.post(() -> getBridge().getWebView().evaluateJavascript(
                    "window.__lumaImeVisible=" + imeVisible + ";if(typeof window.lumaNativeIme==='function')window.lumaNativeIme(" + imeVisible + ")", null));
            }
            ViewGroup.MarginLayoutParams params = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            int bottom = Math.max(system.bottom, ime.bottom);
            if (params.leftMargin != system.left || params.topMargin != system.top || params.rightMargin != system.right || params.bottomMargin != bottom) {
                params.setMargins(system.left, system.top, system.right, bottom);
                v.setLayoutParams(params);
            }
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(getBridge().getWebView());
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (getBridge() == null) { moveTaskToBack(true); return; }
                getBridge().getWebView().evaluateJavascript(
                    "typeof window.lumaNativeBack === 'function' && window.lumaNativeBack()",
                    handled -> { if (!"true".equals(handled)) moveTaskToBack(true); }
                );
            }
        });
    }

    void applyLumaAppearance(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        int color;
        try { color = Color.parseColor(call.getString("color", dark ? "#242329" : "#F7F5F1")); }
        catch (IllegalArgumentException e) { color = Color.parseColor(dark ? "#242329" : "#F7F5F1"); }
        getWindow().getDecorView().setBackgroundColor(color);
        View web = getBridge().getWebView();
        web.setBackgroundColor(color);
        getSharedPreferences(APPEARANCE_PREFS, MODE_PRIVATE).edit().putInt("color", color).apply();
        if (web.getParent() instanceof View) ((View) web.getParent()).setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(!dark);
        controller.setAppearanceLightNavigationBars(!dark);
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        call.resolve();
    }

    void startGoogleAuthorization(PluginCall call) {
        if (pendingAuthorization != null) {
            call.reject("Ya se está autorizando una cuenta.");
            return;
        }
        pendingAuthorization = call;
        silentAuthorization = false;
        pendingAccount = null;
        try {
            accountPicker.launch(AccountManager.newChooseAccountIntent(null, null,
                new String[]{"com.google"}, null, null, null, null));
        } catch (Exception e) {
            fail("No se pudo abrir la selección de cuentas de Google.");
        }
    }

    private void onAccountPicked(ActivityResult result) {
        if (pendingAuthorization == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null) {
            fail("Selección de cuenta cancelada.");
            return;
        }
        String name = data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
        String type = data.getStringExtra(AccountManager.KEY_ACCOUNT_TYPE);
        if (name == null || !"com.google".equals(type)) {
            fail("Selecciona una cuenta de Google válida.");
            return;
        }
        pendingAccount = new Account(name, type);
        requestGoogleAuthorization(Boolean.TRUE.equals(pendingAuthorization.getBoolean("write", false)));
    }

    // Restore only the account explicitly chosen on this device. Never launch UI
    // from a background request, or persist the access token ourselves.
    void restoreGoogleAuthorization(PluginCall call) {
        if (pendingAuthorization != null) { call.reject("Ya se está autorizando una cuenta."); return; }
        String name = sessionPrefs().getString("account", null);
        if (name == null || name.isEmpty()) { needsAuthorization(call); return; }
        pendingAuthorization = call;
        silentAuthorization = true;
        pendingAccount = new Account(name, "com.google");
        String rejectedToken = call.getString("rejectedToken");
        if (rejectedToken != null && !rejectedToken.isEmpty()) {
            Identity.getAuthorizationClient(this).clearToken(ClearTokenRequest.builder().setToken(rejectedToken).build())
                .addOnCompleteListener(this, task -> {
                    if (pendingAuthorization != call) return;
                    if (!task.isSuccessful()) { fail("No se pudo renovar la sesión de Google."); return; }
                    requestGoogleAuthorization(sessionPrefs().getBoolean("write", false));
                });
        } else requestGoogleAuthorization(sessionPrefs().getBoolean("write", false));
    }

    void forgetGoogleAuthorization(PluginCall call) {
        sessionPrefs().edit().clear().apply();
        if (pendingAuthorization != null) {
            PluginCall old = pendingAuthorization;
            pendingAuthorization = null;
            pendingAccount = null;
            needsAuthorization(old);
        }
        call.resolve();
    }

    private void needsAuthorization(PluginCall call) {
        JSObject response = new JSObject();
        response.put("needsAuthorization", true);
        call.resolve(response);
    }

    private void requestGoogleAuthorization(boolean write) {
        PluginCall active = pendingAuthorization;
        if (active == null || pendingAccount == null) return;
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setAccount(pendingAccount)
            .setRequestedScopes(write ? WRITE_SCOPES : SCOPES)
            .build();
        Identity.getAuthorizationClient(this).authorize(request)
            .addOnSuccessListener(this, resultAuth -> {
                if (pendingAuthorization != active) return;
                if (resultAuth.hasResolution()) {
                    if (silentAuthorization) {
                        pendingAuthorization = null;
                        pendingAccount = null;
                        needsAuthorization(active);
                        return;
                    }
                    try {
                        consentPicker.launch(new IntentSenderRequest.Builder(resultAuth.getPendingIntent().getIntentSender()).build());
                    } catch (Exception e) { fail("No se pudo abrir el permiso de Google."); }
                } else complete(resultAuth);
            })
            .addOnFailureListener(this, error -> { if (pendingAuthorization == active) fail(googleError(error)); });
    }

    private void onConsentResult(ActivityResult result) {
        if (pendingAuthorization == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            fail("Autorización de Google cancelada.");
            return;
        }
        try {
            complete(Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(result.getData()));
        } catch (ApiException e) {
            fail(googleError(e));
        }
    }

    private void complete(AuthorizationResult result) {
        if (pendingAuthorization == null) return;
        String token = result.getAccessToken();
        boolean canWrite = result.getGrantedScopes().containsAll(Arrays.asList(
            WRITE_SCOPES.get(0).getScopeUri(), WRITE_SCOPES.get(1).getScopeUri()));
        boolean canRead = result.getGrantedScopes().containsAll(Arrays.asList(
            SCOPES.get(0).getScopeUri(), SCOPES.get(1).getScopeUri()));
        if (token == null || token.isEmpty() || (!canRead && !canWrite)) {
            fail("No se concedieron todos los permisos de lectura.");
            return;
        }
        // Keep only account identity and actual permission mode in private native preferences.
        if (pendingAccount != null) {
            sessionPrefs().edit().putString("account", pendingAccount.name).putBoolean("write", canWrite).apply();
        }
        JSObject response = new JSObject();
        response.put("accessToken", token);
        response.put("expiresIn", 2700);
        response.put("canWrite", canWrite);
        PluginCall call = pendingAuthorization;
        pendingAuthorization = null;
        pendingAccount = null;
        call.resolve(response);
    }

    private String googleError(Exception error) {
        if (error instanceof ApiException) {
            return "Google no pudo autorizar Luma (código " + ((ApiException) error).getStatusCode() +
                "). Comprueba el cliente Android, la huella SHA-1 y el usuario de prueba.";
        }
        return "No se pudo autorizar Google. Revisa la conexión y los servicios de Google Play.";
    }

    private void fail(String message) {
        if (pendingAuthorization == null) return;
        PluginCall call = pendingAuthorization;
        pendingAuthorization = null;
        pendingAccount = null;
        call.reject(message);
    }
}
