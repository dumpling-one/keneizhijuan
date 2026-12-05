import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/app_provider.dart';
import '../utils/constants.dart';
import '../services/api_service.dart';

class ResourcePage extends StatefulWidget {
  const ResourcePage({super.key});

  @override
  State<ResourcePage> createState() => _ResourcePageState();
}

class _ResourcePageState extends State<ResourcePage> {
  List<dynamic> _resources = [];
  bool _isLoading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final list = await context.read<AppProvider>().loadResources();
      setState(() => _resources = list);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (_) {
      setState(() => _error = '加载失败，请检查网络');
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  IconData _iconForName(String name) {
    final lower = name.toLowerCase();
    if (lower.endsWith('.pdf')) return Icons.picture_as_pdf;
    if (lower.endsWith('.doc') || lower.endsWith('.docx')) return Icons.description;
    if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return Icons.slideshow;
    if (lower.endsWith('.xls') || lower.endsWith('.xlsx')) return Icons.table_chart;
    if (lower.endsWith('.java')) return Icons.code;
    if (lower.endsWith('.mp4') || lower.endsWith('.mov')) return Icons.play_circle;
    return Icons.insert_drive_file;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('课程资料')),
      backgroundColor: AppColors.background,
      body: _isLoading && _resources.isEmpty
          ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
          : RefreshIndicator(
              onRefresh: _load,
              color: AppColors.primary,
              child: _buildBody(),
            ),
    );
  }

  Widget _buildBody() {
    if (_error != null) {
      return ListView(
        children: [
          SizedBox(height: MediaQuery.of(context).size.height * 0.3),
          Center(
            child: Column(
              children: [
                const Icon(Icons.error_outline, size: 48, color: AppColors.gray),
                const SizedBox(height: 10),
                Text(_error!, style: const TextStyle(color: AppColors.gray)),
              ],
            ),
          ),
        ],
      );
    }

    if (_resources.isEmpty) {
      return ListView(
        children: [
          SizedBox(height: MediaQuery.of(context).size.height * 0.3),
          const Center(
            child: Column(
              children: [
                Icon(Icons.folder_open, size: 56, color: AppColors.gray),
                SizedBox(height: 10),
                Text('暂无资料', style: TextStyle(color: AppColors.gray)),
              ],
            ),
          ),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSizes.padding),
      itemCount: _resources.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (ctx, index) {
        final res = _resources[index] as Map<String, dynamic>;
        final name = res['name'] as String? ?? res['filename'] as String? ?? '未命名';
        final size = res['size'] as int? ?? 0;
        final createdAt = res['createdAt'] as String?;
        final url = res['url'] as String?;

        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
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
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppColors.blueLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(_iconForName(name), color: AppColors.primary, size: 26),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: AppColors.dark,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Text(
                          _formatSize(size),
                          style: const TextStyle(fontSize: 12, color: AppColors.gray),
                        ),
                        if (createdAt != null) ...[
                          const SizedBox(width: 8),
                          Text(
                            _formatDate(createdAt),
                            style: const TextStyle(fontSize: 12, color: AppColors.gray),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
              if (url != null)
                IconButton(
                  onPressed: () => _preview(url),
                  icon: const Icon(Icons.visibility, color: AppColors.primary),
                  tooltip: '预览',
                ),
            ],
          ),
        );
      },
    );
  }

  String _formatSize(int bytes) {
    if (bytes < 1024) return '$bytes B';
    if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
    return '${(bytes / 1024 / 1024).toStringAsFixed(2)} MB';
  }

  String _formatDate(String raw) {
    try {
      final dt = DateTime.parse(raw);
      return DateFormat('yyyy-MM-dd HH:mm').format(dt);
    } catch (_) {
      return '';
    }
  }

  void _preview(String url) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('请在浏览器中访问资料地址: $url')),
    );
  }
}
