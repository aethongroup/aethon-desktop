package com.aethon.lucid;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LucidNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
