package com.inkless.merahisaab;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.inkless.merahisaab.echo.EchoPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Native speech (in + out) and the Echo Pod; must be registered before the bridge starts.
        registerPlugin(EchoPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
