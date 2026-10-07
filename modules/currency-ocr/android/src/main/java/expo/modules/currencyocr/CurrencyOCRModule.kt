package expo.modules.currencyocr

import android.net.Uri
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import java.io.File
import java.util.UUID
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CurrencyOCRModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CurrencyOCR")
    AsyncFunction("renderPdf") { uri: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("DOCUMENT_CONTEXT_UNAVAILABLE")
      val parsed = Uri.parse(uri)
      require(parsed.scheme == "file") { "Choose a local PDF document." }
      val file = File(parsed.path ?: "").canonicalFile
      require(file.path.startsWith(context.cacheDir.canonicalPath + File.separator)) { "Choose a PDF from the document picker." }
      require(file.length() in 1..(12L * 1024 * 1024)) { "Choose a PDF smaller than 12 MB." }
      val header = ByteArray(5)
      file.inputStream().use { require(it.read(header) == 5 && String(header, Charsets.US_ASCII) == "%PDF-") { "Invalid PDF document." } }
      ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
        PdfRenderer(descriptor).use { pdf ->
          require(pdf.pageCount == 1) { "Please upload one currency note at a time. Choose a single-page PDF." }
          pdf.openPage(0).use { page ->
            require(page.width > 0 && page.height > 0) { "Invalid PDF page." }
            val scale = minOf(2.0, 2048.0 / maxOf(page.width, page.height))
            val width = maxOf(1, (page.width * scale).toInt())
            val height = maxOf(1, (page.height * scale).toInt())
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
              bitmap.eraseColor(Color.WHITE)
              page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              val output = File(context.cacheDir, "currencyai-pdf-${UUID.randomUUID()}.jpg")
              output.outputStream().use { require(bitmap.compress(Bitmap.CompressFormat.JPEG, 95, it)) { "PDF rendering failed." } }
              mapOf("uri" to Uri.fromFile(output).toString(), "width" to width, "height" to height)
            } finally { bitmap.recycle() }
          }
        }
      }
    }
    AsyncFunction("recognize") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw IllegalStateException("OCR_CONTEXT_UNAVAILABLE")
      val image = InputImage.fromFilePath(context, Uri.parse(uri))
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer.process(image)
        .addOnSuccessListener { result ->
          promise.resolve(mapOf("text" to result.text, "elements" to result.textBlocks.flatMap { block ->
            block.lines.flatMap { line -> line.elements.map { element ->
              mapOf("text" to element.text, "confidence" to element.confidence.toDouble())
            } }
          }))
        }
        .addOnFailureListener { error -> promise.reject("OCR_FAILED", error.message, error) }
        .addOnCompleteListener { recognizer.close() }
    }
  }
}
