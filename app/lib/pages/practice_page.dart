import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/paper.dart';
import '../providers/app_provider.dart';
import '../utils/constants.dart';
import '../services/api_service.dart';
import '../widgets/question_card.dart';
import '../widgets/loading_overlay.dart';
import 'result_page.dart';

class PracticePage extends StatefulWidget {
  final bool autogenerate;
  const PracticePage({super.key, this.autogenerate = false});

  @override
  State<PracticePage> createState() => _PracticePageState();
}

class _PracticePageState extends State<PracticePage> {
  Paper? _paper;
  bool _isLoading = false;
  bool _isSubmitting = false;
  String? _error;
  final Map<String, String> _answers = {};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (widget.autogenerate) {
        _generatePaper();
      } else {
        _load();
      }
    });
  }

  Future<void> _generatePaper() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final provider = context.read<AppProvider>();
      final paper = await provider.generatePracticePaper();
      setState(() => _paper = paper);
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (_) {
      setState(() => _error = '生成练习卷失败，请检查网络');
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final provider = context.read<AppProvider>();
      final papers = await provider.loadPapers(paperType: 'practice');
      if (papers.isEmpty) {
        setState(() => _error = '暂无可做的练习卷');
      } else {
        final detail = await provider.loadPaperDetail(papers.first.id);
        setState(() => _paper = detail);
      }
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (_) {
      setState(() => _error = '加载失败');
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _submit() async {
    if (_paper == null) return;
    // validate
    final unanswered = _paper!.questions.where((q) {
      final ans = _answers[q.id.toString()];
      return ans == null || ans.isEmpty;
    }).length;

    if (unanswered > 0) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('提示'),
          content: Text('还有 $unanswered 题未作答，确定提交吗？'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('继续答题'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('确定提交'),
            ),
          ],
        ),
      );
      if (confirmed != true) return;
    }

    setState(() => _isSubmitting = true);
    try {
      final provider = context.read<AppProvider>();
      final data = await provider.submitAnswer(
        paperId: _paper!.id,
        answers: _answers,
      );

      if (!mounted) return;

      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => ResultPage(resultData: data, paper: _paper!),
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.message)),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('提交失败，请重试')),
      );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_paper?.title ?? '前置自主练习'),
        actions: [
          if (_paper != null && _paper!.questions.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: Center(
                child: Text(
                  '${_answers.length}/${_paper!.questions.length}',
                  style: const TextStyle(fontSize: 13, color: AppColors.gray),
                ),
              ),
            ),
        ],
      ),
      backgroundColor: AppColors.background,
      body: LoadingOverlay(
        isLoading: _isSubmitting,
        message: 'AI 正在批阅中...',
        child: _isLoading && _paper == null
            ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
            : _buildBody(),
      ),
    );
  }

  Widget _buildBody() {
    if (_error != null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.error_outline, size: 56, color: AppColors.gray),
            const SizedBox(height: 10),
            Text(_error!, style: const TextStyle(color: AppColors.gray)),
            const SizedBox(height: 18),
            ElevatedButton(
              onPressed: _generatePaper,
              child: const Text('重新生成'),
            ),
          ],
        ),
      );
    }

    if (_paper == null) {
      return const Center(child: CircularProgressIndicator());
    }

    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(AppSizes.padding),
            children: [
              Container(
                padding: const EdgeInsets.all(12),
                margin: const EdgeInsets.only(bottom: AppSizes.padding),
                decoration: BoxDecoration(
                  color: AppColors.blueLight,
                  borderRadius: BorderRadius.circular(AppSizes.cardRadius),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.lightbulb, color: AppColors.primary, size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '本卷由 AI 豆包智能生成，共 ${_paper!.questions.length} 题，总分 ${_paper!.totalScore} 分',
                        style: const TextStyle(fontSize: 13, color: AppColors.primary),
                      ),
                    ),
                  ],
                ),
              ),
              ...List.generate(_paper!.questions.length, (index) {
                final q = _paper!.questions[index];
                return QuestionCard(
                  index: index + 1,
                  question: q,
                  initialAnswer: _answers[q.id.toString()],
                  onAnswerChange: (ans) {
                    setState(() {
                      _answers[q.id.toString()] = ans;
                    });
                  },
                );
              }),
              const SizedBox(height: 100),
            ],
          ),
        ),
        _buildBottomBar(),
      ],
    );
  }

  Widget _buildBottomBar() {
    return Container(
      padding: const EdgeInsets.all(AppSizes.padding),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.06),
            blurRadius: 8,
            offset: const Offset(0, -2),
          ),
        ],
      ),
      child: SizedBox(
        width: double.infinity,
        height: 48,
        child: ElevatedButton(
          onPressed: _isSubmitting ? null : _submit,
          child: const Text('提交试卷'),
        ),
      ),
    );
  }
}
