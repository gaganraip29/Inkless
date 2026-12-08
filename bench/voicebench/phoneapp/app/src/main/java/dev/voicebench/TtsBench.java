package dev.voicebench;

import android.app.Instrumentation;
import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Saves the phone's own Google voice saying every test sentence to a WAV file and times it. No screen, no sound.
 * Output: /sdcard/Android/data/dev.voicebench/files/tts/<lang>-<id>.wav and results.json.
 * Argument "network" = "allow" also uses a voice that needs the internet when no offline one is installed.
 */
public class TtsBench extends Instrumentation {
    private Bundle args;

    @Override
    public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        args = arguments;
        start();
    }

    @Override
    public void onStart() {
        Bundle res = new Bundle();
        try {
            res.putString("result", run());
            finish(0, res);
        } catch (Throwable t) {
            res.putString("error", android.util.Log.getStackTraceString(t));
            finish(1, res);
        }
    }

    private String run() throws Exception {
        Context ctx = getTargetContext();
        boolean allowNetwork = "allow".equals(args.getString("network"));
        File out = new File(ctx.getExternalFilesDir(null), "tts");
        out.mkdirs();
        CountDownLatch ready = new CountDownLatch(1);
        int[] status = {-99};
        long t0 = SystemClock.elapsedRealtime();
        TextToSpeech tts = new TextToSpeech(ctx, s -> { status[0] = s; ready.countDown(); }, "com.google.android.tts");
        ready.await(30, TimeUnit.SECONDS);
        long initMs = SystemClock.elapsedRealtime() - t0;
        if (status[0] != TextToSpeech.SUCCESS) return "tts init failed " + status[0];

        JSONObject result = new JSONObject();
        result.put("init_ms", initMs);
        result.put("engine", tts.getDefaultEngine());
        JSONArray voices = new JSONArray();
        for (Voice v : tts.getVoices()) {
            String l = v.getLocale().getLanguage();
            if (!(l.equals("hi") || l.equals("mr") || l.equals("kn") || l.equals("ta") || l.equals("te"))) continue;
            voices.put(new JSONObject().put("name", v.getName()).put("locale", v.getLocale().toLanguageTag())
                    .put("network", v.isNetworkConnectionRequired())
                    .put("installed", !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))
                    .put("quality", v.getQuality()));
        }
        result.put("voices", voices);

        InputStream in = ctx.getAssets().open("sentences.json");
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        for (int n; (n = in.read(buf)) > 0; ) bo.write(buf, 0, n);
        JSONObject sentences = new JSONObject(bo.toString("UTF-8"));

        final CountDownLatch[] done = new CountDownLatch[1];
        final String[] err = {null};
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { done[0].countDown(); }
            @Override public void onError(String id) { err[0] = "error"; done[0].countDown(); }
            @Override public void onError(String id, int code) { err[0] = "error " + code; done[0].countDown(); }
        });

        JSONArray rows = new JSONArray();
        Iterator<String> langs = sentences.keys();
        while (langs.hasNext()) {
            String lang = langs.next();
            Voice pick = null;
            for (Voice v : tts.getVoices()) {
                if (!v.getLocale().getLanguage().equals(lang)) continue;
                boolean installed = !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
                boolean offline = !v.isNetworkConnectionRequired() && installed;
                if (!offline && !allowNetwork) continue;
                // Prefer an offline voice; among equals, the default-looking "-x-...a-" female voice comes first by name.
                if (pick == null || (offline && pick.isNetworkConnectionRequired()) || (offline == !pick.isNetworkConnectionRequired() && v.getName().compareTo(pick.getName()) < 0)) pick = v;
            }
            if (pick == null) { rows.put(new JSONObject().put("lang", lang).put("skipped", "no offline voice installed")); continue; }
            tts.setVoice(pick);
            JSONArray items = sentences.getJSONArray(lang);
            for (int i = 0; i < items.length(); i++) {
                JSONObject it = items.getJSONObject(i);
                String id = lang + "-" + it.getString("id");
                File f = new File(out, id + ".wav");
                done[0] = new CountDownLatch(1);
                err[0] = null;
                long t = SystemClock.elapsedRealtime();
                tts.synthesizeToFile(it.getString("text"), new Bundle(), f, id);
                done[0].await(60, TimeUnit.SECONDS);
                long ms = SystemClock.elapsedRealtime() - t;
                rows.put(new JSONObject().put("lang", lang).put("id", it.getString("id")).put("voice", pick.getName())
                        .put("network", pick.isNetworkConnectionRequired()).put("ms", ms).put("audio_s", wavSeconds(f))
                        .put("error", err[0] == null ? JSONObject.NULL : err[0]));
            }
        }
        result.put("rows", rows);
        tts.shutdown();
        try (FileOutputStream fo = new FileOutputStream(new File(ctx.getExternalFilesDir(null), "results.json"))) {
            fo.write(result.toString(1).getBytes(StandardCharsets.UTF_8));
        }
        return "ok " + rows.length();
    }

    private static double wavSeconds(File f) {
        try (RandomAccessFile r = new RandomAccessFile(f, "r")) {
            byte[] h = new byte[44];
            r.readFully(h);
            int rate = (h[24] & 0xff) | (h[25] & 0xff) << 8 | (h[26] & 0xff) << 16 | (h[27] & 0xff) << 24;
            int bits = (h[34] & 0xff) | (h[35] & 0xff) << 8;
            int ch = (h[22] & 0xff) | (h[23] & 0xff) << 8;
            return (f.length() - 44) / (double) (rate * ch * (bits / 8));
        } catch (Exception e) {
            return -1;
        }
    }
}
