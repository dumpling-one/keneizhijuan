import 'package:flutter/material.dart';
import '../utils/constants.dart';

enum StatusType { info, success, warning, danger }

class StatusCard extends StatelessWidget {
  final StatusType type;
  final String title;
  final String message;
  final IconData icon;

  const StatusCard({
    super.key,
    this.type = StatusType.info,
    required this.title,
    required this.message,
    this.icon = Icons.info_outline,
  });

  Color get _bgColor {
    switch (type) {
      case StatusType.success:
        return AppColors.greenLight;
      case StatusType.warning:
        return const Color(0xFFFFF5E6);
      case StatusType.danger:
        return AppColors.redLight;
      case StatusType.info:
      default:
        return AppColors.blueLight;
    }
  }

  Color get _fgColor {
    switch (type) {
      case StatusType.success:
        return AppColors.green;
      case StatusType.warning:
        return const Color(0xFFFF9500);
      case StatusType.danger:
        return AppColors.red;
      case StatusType.info:
      default:
        return AppColors.primary;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: _bgColor,
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: _fgColor, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    color: _fgColor,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  message,
                  style: const TextStyle(
                    fontSize: 13,
                    color: AppColors.dark,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
