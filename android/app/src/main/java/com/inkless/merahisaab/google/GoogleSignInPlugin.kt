package com.inkless.merahisaab.google

import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * "Continue with Google": shows Android's own account sheet and hands the Google ID token back to the app,
 * which exchanges it with Supabase (cloud.ts). Google does not allow its web sign-in page inside a WebView.
 */
@CapacitorPlugin(name = "GoogleSignIn")
class GoogleSignInPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    @PluginMethod
    fun signIn(call: PluginCall) {
        val clientId = call.getString("clientId")
        val nonce = call.getString("nonce")
        if (clientId.isNullOrBlank() || nonce.isNullOrBlank()) {
            call.reject("clientId and nonce are needed", "failed")
            return
        }
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build())
            .build()
        scope.launch {
            try {
                val credential = CredentialManager.create(activity).getCredential(activity, request).credential
                if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
                    call.resolve(JSObject().put("idToken", token))
                } else {
                    call.reject("unexpected credential", "failed")
                }
            } catch (e: GetCredentialCancellationException) {
                // Also what Android reports when the SHA-1 or package name is not registered with Google.
                Log.w(TAG, "cancelled: ${e.message}")
                call.reject("cancelled", "cancelled")
            } catch (e: NoCredentialException) {
                Log.w(TAG, "no account: ${e.message}")
                call.reject("no Google account", "no_account")
            } catch (e: Exception) {
                Log.w(TAG, "failed", e)
                call.reject("sign-in failed", "failed")
            }
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
    }

    private companion object {
        const val TAG = "GoogleSignIn"
    }
}
