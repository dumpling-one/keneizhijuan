import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../models/record.dart';
import '../providers/app_provider.dart';
import '../utils/constants.dart';
import '../services/api_service.dart';

class RecordsPage extends StatefulWidget {
  const RecordsPage({super.key});

  @override
  State<RecordsPage> createState() => _RecordsPageState();
}

class _RecordsPageState extends State<RecordsPage> {
  List<Record> _records = [];
  List<Record> _filtered = [];
  bool _isLoading = false;
  String? _filterType = 'all';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
    });
    try {
      final list = await context.read<AppProvider>().loadRecords();
      list.sort((a, b) => b.submittedAt.compareTo(a.submittedAt));
      setState(() {
        _records = list;
        _applyFilter();
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('加载失败')),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _applyFilter() {
    if (_filterType == null || _filterType == 'all') {
      _filtered = List.from(_records);
    } else {
      _filtered = _records.where((r) => r.paperType == _filterType).toList();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('学习记录')),
      backgroundColor: AppColors.background,
      body: Column(
        children: [
          _buildFilterRow(),
          Expanded(
            child: _isLoading && _records.isEmpty
                ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
                : RefreshIndicator(
                    onRefresh: _load,
                    color: AppColors.primary,
                    child: _buildList(),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterRow() {
    final options = <_FilterOption>[
      const _FilterOption(value: 'all', label: '全部'),
      const _FilterOption(value: 'pre_test', label: '摸底'),
      const _FilterOption(value: 'practice', label: '补练'),
      const _FilterOption(value: 'final_test', label: '终结'),
    ];
    return Container(
      height: 44,
      padding: const EdgeInsets.symmetric(horizontal: AppSizes.padding),
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: options.length,
        separatorBuilder: (_, __) => const SizedBox(width: 8),
        itemBuilder: (ctx, index) {
          final opt = options[index];
          final selected = _filterType == opt.value;
          return GestureDetector(
            onTap: () {
              setState(() {
                _filterType = opt.value;
                _applyFilter();
              });
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              decoration: BoxDecoration(
                color: selected ? AppColors.primary : Colors.white,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(
                  color: selected ? AppColors.primary : AppColors.divider,
                ),
              ),
              alignment: Alignment.center,
              child: Text(
                opt.label,
                style: TextStyle(
                  color: selected ? Colors.white : AppColors.gray,
                  fontSize: 13,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildList() {
    if (_filtered.isEmpty) {
      return ListView(
        children: [
          SizedBox(height: MediaQuery.of(context).size.height * 0.25),
          const Center(
            child: Column(
              children: [
                Icon(Icons.folder_open, size: 56, color: AppColors.gray),
                SizedBox(height: 10),
                Text('暂无记录', style: TextStyle(color: AppColors.gray)),
              ],
            ),
          ),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSizes.padding),
      itemCount: _filtered.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (ctx, index) => _buildItem(_filtered[index]),
    );
  }

  Widget _buildItem(Record r) {
    final passColor = r.isPass ? AppColors.green : AppColors.red;
    final typeColor = _colorForType(r.paperType);
    final typeBgColor = _bgColorForType(r.paperType);
    final formattedDate = DateFormat('yyyy-MM-dd HH:mm').format(r.submittedAt);

    return InkWell(
      borderRadius: BorderRadius.circular(AppSizes.cardRadius),
      onTap: () {
        // 简单展示 - 可扩展为打开 ResultPage
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('${r.paperTitle} · ${r.score.toStringAsFixed(0)}分')),
        );
      },
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppSizes.cardRadius),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.03),
              blurRadius: 6,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: typeBgColor,
                borderRadius: BorderRadius.circular(10),
              ),
              alignment: Alignment.center,
              child: Text(
                r.score.toStringAsFixed(0),
                style: TextStyle(
                  color: passColor,
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: typeBgColor,
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          r.typeLabel,
                          style: TextStyle(color: typeColor, fontSize: 11),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          r.paperTitle,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: AppColors.dark,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(
                        r.isPass ? Icons.check_circle : Icons.cancel,
                        size: 14,
                        color: passColor,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        r.isPass ? '已达标' : '未达标',
                        style: TextStyle(color: passColor, fontSize: 12),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        formattedDate,
                        style: const TextStyle(fontSize: 12, color: AppColors.gray),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right, color: AppColors.gray),
          ],
        ),
      ),
    );
  }

  Color _colorForType(String type) {
    switch (type) {
      case 'pre_test':
        return const Color(0xFF5856D6);
      case 'practice':
        return const Color(0xFFFF9500);
      case 'final_test':
        return AppColors.green;
      default:
        return AppColors.primary;
    }
  }

  Color _bgColorForType(String type) {
    switch (type) {
      case 'pre_test':
        return const Color(0xFFECEAFD);
      case 'practice':
        return const Color(0xFFFFF5E6);
      case 'final_test':
        return AppColors.greenLight;
      default:
        return AppColors.blueLight;
    }
  }
}

class _FilterOption {
  final String value;
  final String label;
  const _FilterOption({required this.value, required this.label});
}
