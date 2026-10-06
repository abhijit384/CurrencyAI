package expo.modules.currencyocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CurrencyOCRModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CurrencyOCR")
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
