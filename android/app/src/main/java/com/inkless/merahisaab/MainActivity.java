package com.inkless.merahisaab;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.inkless.merahisaab.echo.EchoPlugin;
import com.inkless.merahisaab.google.GoogleSignInPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Native speech (in + out) and the Echo Pod; must be registered before the bridge starts.
        registerPlugin(EchoPlugin.class);
        registerPlugin(GoogleSignInPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
