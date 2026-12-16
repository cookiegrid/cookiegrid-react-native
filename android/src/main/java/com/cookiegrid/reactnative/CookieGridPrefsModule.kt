package com.cookiegrid.reactnative

import android.content.Context
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType
import com.facebook.react.uimanager.ViewManager

/** Stores the choice and the IAB TCF keys in the default SharedPreferences, where ad SDKs read the IABTCF_ keys. */
class CookieGridPrefsModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val prefs get() = reactApplicationContext.getSharedPreferences("${reactApplicationContext.packageName}_preferences", Context.MODE_PRIVATE)

  override fun getName() = "CookieGridPrefs"

  @ReactMethod
  fun setValues(values: ReadableMap, promise: Promise) {
    val edit = prefs.edit()
    val it = values.keySetIterator()
    while (it.hasNextKey()) {
      val key = it.nextKey()
      // IAB says numbers are stored as integers and everything else as strings.
      if (values.getType(key) == ReadableType.Number) edit.putInt(key, values.getDouble(key).toInt()) else edit.putString(key, values.getString(key))
    }
    edit.apply()
    promise.resolve(null)
  }

  @ReactMethod
  fun getString(key: String, promise: Promise) {
    promise.resolve(prefs.all[key]?.toString())
  }

  @ReactMethod
  fun remove(keys: ReadableArray, promise: Promise) {
    val edit = prefs.edit()
    for (i in 0 until keys.size()) edit.remove(keys.getString(i))
    edit.apply()
    promise.resolve(null)
  }

  @ReactMethod
  fun keys(prefix: String, promise: Promise) {
    val out = Arguments.createArray()
    prefs.all.keys.filter { it.startsWith(prefix) }.forEach { out.pushString(it) }
    promise.resolve(out)
  }
}

class CookieGridPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(CookieGridPrefsModule(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
