package com.litfrapps.musclelab.downloadsaver

import android.content.ContentResolver
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException

class DownloadSaverModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MuscleLabDownloadSaver")

    AsyncFunction("saveToDownloads") Coroutine { filename: String, content: String, mimeType: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        return@Coroutine null
      }

      val safeName = filename.trim()
      if (
        safeName.isEmpty() ||
        safeName == "." ||
        safeName == ".." ||
        safeName.contains('/') ||
        safeName.contains('\\')
      ) {
        throw IllegalArgumentException("Invalid export filename.")
      }

      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
          put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
          put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
          put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
          put(MediaStore.MediaColumns.IS_PENDING, 1)
        }

        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
          ?: throw IOException("Unable to create file in Downloads.")

        try {
          val stream = resolver.openOutputStream(uri, "w")
            ?: throw IOException("Unable to open Downloads file for writing.")
          stream.use { output ->
            output.write(content.toByteArray(Charsets.UTF_8))
            output.flush()
          }
          val publish = ContentValues().apply {
            put(MediaStore.MediaColumns.IS_PENDING, 0)
          }
          val updated = resolver.update(uri, publish, null, null)
          if (updated < 1) {
            throw IOException("Unable to publish file in Downloads.")
          }
        } catch (err: Throwable) {
          runCatching { resolver.delete(uri, null, null) }
          throw err
        }

        queryDisplayName(resolver, uri)?.takeIf { it.isNotBlank() } ?: ""
      }
    }
  }

  private fun queryDisplayName(resolver: ContentResolver, uri: Uri): String? {
    return runCatching {
      resolver.query(
        uri,
        arrayOf(MediaStore.MediaColumns.DISPLAY_NAME),
        null,
        null,
        null
      )?.use { cursor ->
        if (cursor.moveToFirst()) cursor.getString(0) else null
      }
    }.getOrNull()
  }
}
