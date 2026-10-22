import '../../core/localization/app_strings.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/models/history_model.dart';
import '../../core/services/haptics_service.dart';
import '../../core/services/voice_service.dart';
import '../../core/theme/app_colors.dart';
import '../../core/widgets/currency_badge.dart';
import '../../core/widgets/glass_card.dart';
import 'history_notifier.dart';

class HistoryScreen extends ConsumerStatefulWidget {
  final bool embedded;

  const HistoryScreen({super.key, this.embedded = false});

  @override
  ConsumerState<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends ConsumerState<HistoryScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      // Home keeps this tab mounted in an IndexedStack even while it is
      // hidden. Its hidden screen must not announce itself on app launch.
      if (!widget.embedded) {
        ref.read(historyProvider.notifier).loadHistory();
        VoiceService.instance.speak(
          'Scan history. Explore previous scans individually. Choose Refresh to update.',
        );
      }
    });
  }

  void _showDeleteDialog(String id) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(AppStrings.t('Delete Scan Record')),
        content: Text(
          AppStrings.t(
            'Do you want to permanently delete this scan record from cloud history?',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(AppStrings.t('Cancel')),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () async {
              Navigator.of(ctx).pop();
              HapticsService.medium();
              await ref.read(historyProvider.notifier).deleteItem(id);
              VoiceService.instance.speak('Record deleted.');
            },
            child: Text(AppStrings.t('Delete')),
          ),
        ],
      ),
    );
  }

  void _showClearAllDialog() {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(AppStrings.t('Clear All History')),
        content: Text(
          AppStrings.t('This will delete all your scan records permanently.'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(AppStrings.t('Cancel')),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () async {
              Navigator.of(ctx).pop();
              HapticsService.heavy();
              await ref.read(historyProvider.notifier).clearAll();
              VoiceService.instance.speak('All history records cleared.');
            },
            child: Text(AppStrings.t('Clear All')),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final historyState = ref.watch(historyProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(AppStrings.t('Scan History')),
        automaticallyImplyLeading: !widget.embedded,
        actions: [
          if (historyState.items.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.delete_sweep_rounded),
              tooltip: AppStrings.t('Clear all history'),
              onPressed: _showClearAllDialog,
            ),
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: AppStrings.t('Refresh history'),
            onPressed: () async {
              HapticsService.light();
              await ref.read(historyProvider.notifier).loadHistory();
              VoiceService.instance.speak('History refreshed.');
            },
          ),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => ref.read(historyProvider.notifier).loadHistory(),
          child: historyState.isLoading && historyState.items.isEmpty
              ? Center(
                  child: CircularProgressIndicator(
                    color: AppColors.primaryLight,
                  ),
                )
              : historyState.items.isEmpty
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(32),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Container(
                          width: 100,
                          height: 100,
                          decoration: BoxDecoration(
                            color: AppColors.primaryLight.withOpacity(0.12),
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(
                            Icons.history_rounded,
                            size: 52,
                            color: AppColors.primary,
                          ),
                        ),
                        SizedBox(height: 20),
                        Text(
                          AppStrings.t('No Scans Yet'),
                          style: TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w700,
                            color: isDark
                                ? AppColors.textPrimaryDark
                                : AppColors.textPrimaryLight,
                          ),
                        ),
                        SizedBox(height: 8),
                        Text(
                          AppStrings.t(
                            'Scanned banknotes and security results will appear here automatically.',
                          ),
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 14,
                            color: isDark
                                ? AppColors.textSecondaryDark
                                : AppColors.textSecondaryLight,
                          ),
                        ),
                      ],
                    ),
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 12,
                  ),
                  itemCount: historyState.items.length,
                  itemBuilder: (context, index) {
                    final item = historyState.items[index];
                    return _HistoryCard(
                      item: item,
                      onDelete: () => _showDeleteDialog(item.id),
                    );
                  },
                ),
        ),
      ),
    );
  }
}

class _HistoryCard extends StatelessWidget {
  final HistoryItem item;
  final VoidCallback onDelete;

  const _HistoryCard({required this.item, required this.onDelete});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final isRecognized =
        item.status == 'RECOGNIZED' && item.denomination != null;
    final dateStr = DateFormat('dd MMM yyyy, hh:mm a').format(item.createdAt);

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      child: GlassCard(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            CurrencyBadge(denomination: item.denomination, size: 38),
            SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isRecognized
                        ? '₹${item.denomination} Banknote'
                        : item.status == 'INVALID_CURRENCY_NOTE'
                        ? '₹2000 Note (Unsupported)'
                        : item.status,
                    style: TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                      color: isDark
                          ? AppColors.textPrimaryDark
                          : AppColors.textPrimaryLight,
                    ),
                  ),
                  SizedBox(height: 4),
                  Text(
                    dateStr,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMutedLight,
                    ),
                  ),
                  if (item.visualAssistance != null &&
                      item.visualAssistance!.isNotEmpty) ...[
                    SizedBox(height: 6),
                    Text(
                      item.visualAssistance!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12,
                        color: isDark
                            ? AppColors.textSecondaryDark
                            : AppColors.textSecondaryLight,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            IconButton(
              icon: const Icon(
                Icons.delete_outline_rounded,
                color: AppColors.error,
                size: 20,
              ),
              tooltip: AppStrings.t('Delete record'),
              onPressed: onDelete,
            ),
          ],
        ),
      ),
    );
  }
}
