package com.example

import android.Manifest
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

  @Test
  fun `read string from context`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val appName = context.getString(R.string.app_name)
    assertEquals("Light Master", appName)
  }

  @Test
  fun `verify offline manifest configuration and portrait lock`() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    val pm = context.packageManager
    val pkgInfo = pm.getPackageInfo(
      context.packageName,
      PackageManager.GET_PERMISSIONS or PackageManager.GET_ACTIVITIES
    )
    assertEquals("com.aistudio.lightmaster.kxqvmp", context.packageName)

    val requested = pkgInfo.requestedPermissions?.toSet() ?: emptySet()
    assertFalse("Offline game must not request INTERNET", requested.contains(Manifest.permission.INTERNET))
    assertFalse("Must not request location", requested.contains(Manifest.permission.ACCESS_FINE_LOCATION))
    assertFalse("Must not request camera", requested.contains(Manifest.permission.CAMERA))
    assertFalse("Must not request storage", requested.contains(Manifest.permission.READ_EXTERNAL_STORAGE))

    val mainActivity = pkgInfo.activities?.firstOrNull { it.name == MainActivity::class.java.name }
    assertTrue("MainActivity must be registered", mainActivity != null)
    assertEquals(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT, mainActivity!!.screenOrientation)
  }
}
