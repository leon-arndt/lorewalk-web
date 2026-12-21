package com.lorewalk.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

// Reads the hardware step counter of the phone. The sensor counts every step
// since the last restart of the phone, also while Lorewalk is closed and the
// screen is off. The web code turns the total into the steps of each day.
@CapacitorPlugin(
    name = "StepSensor",
    permissions = { @Permission(alias = StepSensorPlugin.ACTIVITY, strings = { Manifest.permission.ACTIVITY_RECOGNITION }) }
)
public class StepSensorPlugin extends Plugin {
    static final String ACTIVITY = "activity";
    // The sensor reports its count soon after a listener registers. A phone that
    // stays silent for this long gets an error, not a call that never ends.
    private static final long READ_TIMEOUT_MS = 3000;

    private Sensor counter() {
        SensorManager manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        return manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    // Before Android 10 the permission does not exist, and every app may read the sensor.
    private boolean granted() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true;
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", counter() != null);
        call.resolve(result);
    }

    @PluginMethod
    public void hasPermission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", granted());
        call.resolve(result);
    }

    @PluginMethod
    public void askPermission(PluginCall call) {
        if (granted()) {
            hasPermission(call);
            return;
        }
        requestPermissionForAlias(ACTIVITY, call, "onPermission");
    }

    @PermissionCallback
    private void onPermission(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", getPermissionState(ACTIVITY) == PermissionState.GRANTED);
        call.resolve(result);
    }

    // Resolves with the steps since the phone started, and the time of that start in ms.
    @PluginMethod
    public void read(PluginCall call) {
        Sensor sensor = counter();
        if (sensor == null) {
            call.reject("This phone has no step counter.");
            return;
        }
        if (!granted()) {
            call.reject("No permission to read the step counter.", "NO_PERMISSION");
            return;
        }
        SensorManager manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        Handler handler = new Handler(Looper.getMainLooper());
        final boolean[] done = { false };
        SensorEventListener listener = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent event) {
                if (done[0]) return;
                done[0] = true;
                manager.unregisterListener(this);
                JSObject result = new JSObject();
                result.put("steps", Math.round(event.values[0]));
                result.put("bootAt", System.currentTimeMillis() - SystemClock.elapsedRealtime());
                call.resolve(result);
            }

            @Override
            public void onAccuracyChanged(Sensor s, int accuracy) {}
        };
        handler.postDelayed(() -> {
            if (done[0]) return;
            done[0] = true;
            manager.unregisterListener(listener);
            call.reject("The step counter did not answer.");
        }, READ_TIMEOUT_MS);
        manager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL, handler);
    }
}
