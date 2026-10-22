import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

class CurrencyBadge extends StatelessWidget {
  final String? denomination;
  final double size;

  const CurrencyBadge({super.key, required this.denomination, this.size = 36});

  @override
  Widget build(BuildContext context) {
    final color = AppColors.getNoteColor(denomination);

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: size * 0.35,
        vertical: size * 0.15,
      ),
      decoration: BoxDecoration(
        color: color.withOpacity(0.15),
        borderRadius: BorderRadius.circular(size * 0.4),
        border: Border.all(color: color.withOpacity(0.4), width: 1.5),
      ),
      child: Text(
        denomination != null ? '₹$denomination' : '₹---',
        style: TextStyle(
          fontSize: size * 0.45,
          fontWeight: FontWeight.w800,
          color: color,
          letterSpacing: 0.2,
        ),
      ),
    );
  }
}
