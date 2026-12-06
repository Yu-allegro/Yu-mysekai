package com.pjsk.cnmysekai.tool;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MysekaiNativePlugin.class);
        super.onCreate(savedInstanceState);

        File otaActive = new File(getFilesDir(), "ota/active");
        File otaIndex = new File(otaActive, "index.html");
        if (otaIndex.exists()) {
            getBridge().setServerBasePath(otaActive.getAbsolutePath());
        }
    }
}
