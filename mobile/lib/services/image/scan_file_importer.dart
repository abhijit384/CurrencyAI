import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:pdfx/pdfx.dart';

class ScanFileImporter {
  static const int maxBytes = 12 * 1024 * 1024;

  static Future<String?> pickAndPrepare() async {
    final selection = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const [
        'jpg',
        'jpeg',
        'png',
        'webp',
        'heic',
        'heif',
        'pdf',
      ],
      allowMultiple: false,
      withData: true,
    );
    if (selection == null || selection.files.isEmpty) return null;
    final selected = selection.files.single;
    if (selected.size <= 0 || selected.size > maxBytes) {
      throw const ScanImportException(
        'Choose a non-empty image or PDF smaller than 12 MB.',
      );
    }
    final Uint8List bytes =
        selected.bytes ??
        (selected.path == null
            ? throw const ScanImportException(
                'The selected file could not be read.',
              )
            : await File(selected.path!).readAsBytes());
    if (bytes.length > maxBytes) {
      throw const ScanImportException('Choose a file smaller than 12 MB.');
    }

    final extension = selected.extension?.toLowerCase() ?? '';
    final Uint8List imageBytes;
    if (extension == 'pdf') {
      imageBytes = await _renderSinglePagePdf(bytes);
    } else if (const {
      'jpg',
      'jpeg',
      'png',
      'webp',
      'heic',
      'heif',
    }.contains(extension)) {
      imageBytes = bytes;
    } else {
      throw const ScanImportException(
        'Choose a JPEG, PNG, WebP, HEIC, HEIF, or one-page PDF.',
      );
    }
    final directory = await getTemporaryDirectory();
    final path =
        '${directory.path}${Platform.pathSeparator}currencyai_import_${DateTime.now().microsecondsSinceEpoch}.jpg';
    await File(path).writeAsBytes(imageBytes, flush: true);
    return path;
  }

  static Future<Uint8List> _renderSinglePagePdf(Uint8List bytes) async {
    PdfDocument? document;
    PdfPage? page;
    try {
      document = await PdfDocument.openData(bytes);
      if (document.pagesCount != 1) {
        throw const ScanImportException('Only a one-page PDF is supported.');
      }
      page = await document.getPage(1);
      final scale = (2200 / page.width).clamp(1.0, 2.5);
      final rendered = await page.render(
        width: page.width * scale,
        height: page.height * scale,
        format: PdfPageImageFormat.jpeg,
        quality: 88,
      );
      if (rendered == null || rendered.bytes.isEmpty) {
        throw const ScanImportException(
          'The selected PDF page could not be rendered.',
        );
      }
      return rendered.bytes;
    } on ScanImportException {
      rethrow;
    } catch (_) {
      throw const ScanImportException('The selected PDF could not be opened.');
    } finally {
      await page?.close();
      await document?.close();
    }
  }
}

class ScanImportException implements Exception {
  final String message;
  const ScanImportException(this.message);
  @override
  String toString() => message;
}
