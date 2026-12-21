package com.lorewalk.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // A plugin of the app itself must register before the bridge starts.
        registerPlugin(StepSensorPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
