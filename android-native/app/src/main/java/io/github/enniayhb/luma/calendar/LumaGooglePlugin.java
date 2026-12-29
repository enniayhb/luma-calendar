package io.github.enniayhb.luma.calendar;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LumaGoogle")
public class LumaGooglePlugin extends Plugin {
    @PluginMethod
    public void setAppearance(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).applyLumaAppearance(call));
    }
    @PluginMethod
    public void authorize(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).startGoogleAuthorization(call));
    }
    @PluginMethod
    public void restore(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).restoreGoogleAuthorization(call));
    }
    @PluginMethod
    public void forget(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).forgetGoogleAuthorization(call));
    }
}
