import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/models/history_model.dart';
import '../../core/services/api_client.dart';

class HistoryState {
  final bool isLoading;
  final List<HistoryItem> items;
  final String? errorMessage;

  const HistoryState({
    this.isLoading = false,
    this.items = const [],
    this.errorMessage,
  });

  HistoryState copyWith({
    bool? isLoading,
    List<HistoryItem>? items,
    String? errorMessage,
  }) {
    return HistoryState(
      isLoading: isLoading ?? this.isLoading,
      items: items ?? this.items,
      errorMessage: errorMessage,
    );
  }
}

class HistoryNotifier extends StateNotifier<HistoryState> {
  HistoryNotifier() : super(const HistoryState());

  Future<void> loadHistory() async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final items = await ApiClient.instance.getHistory();
      state = state.copyWith(isLoading: false, items: items);
    } catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<void> addScanRecord(HistoryItem item) async {
    try {
      final id = await ApiClient.instance.saveHistory(item);
      final newItem = HistoryItem(
        id: id,
        denomination: item.denomination,
        confidenceLevel: item.confidenceLevel,
        status: item.status,
        predictionMode: item.predictionMode,
        createdAt: item.createdAt,
        visualAssistance: item.visualAssistance,
        mlResult: item.mlResult,
        ocrResult: item.ocrResult,
        geminiResult: item.geminiResult,
      );
      state = state.copyWith(items: [newItem, ...state.items]);
    } catch (e) {
      state = state.copyWith(errorMessage: e.toString());
      rethrow;
    }
  }

  Future<void> deleteItem(String id) async {
    try {
      await ApiClient.instance.deleteHistoryItem(id);
      state = state.copyWith(
        items: state.items.where((i) => i.id != id).toList(),
      );
    } catch (e) {
      state = state.copyWith(errorMessage: e.toString());
      rethrow;
    }
  }

  Future<void> clearAll() async {
    try {
      await ApiClient.instance.clearHistory();
      state = state.copyWith(items: []);
    } catch (e) {
      state = state.copyWith(errorMessage: e.toString());
      rethrow;
    }
  }
}

final historyProvider = StateNotifierProvider<HistoryNotifier, HistoryState>((
  ref,
) {
  return HistoryNotifier();
});
