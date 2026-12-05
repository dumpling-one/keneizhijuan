import 'package:flutter/material.dart';
import '../models/paper.dart';
import '../models/record.dart';
import '../utils/constants.dart';

class ResultPage extends StatefulWidget {
  final Map<String, dynamic> resultData;
  final Paper paper;
  final String? paperType;

  const ResultPage({
    super.key,
    required this.resultData,
    required this.paper,
    this.paperType,
  });

  @override
  State<ResultPage> createState() => _ResultPageState();
}

class _ResultPageState extends State<ResultPage> {
  bool _showAnalysis = false;
  int _currentIndex = 0;

  late final double _score;
  late final double _totalScore;
  late final bool _isPass;
  late final int _wrongCount;
  late final List<AnswerDetail> _details;
  final List<Question> _questions = [];

  @override
  void initState() {
    super.initState();
    _score = (widget.resultData['score'] as num?)?.toDouble() ?? 0;
    _totalScore = (widget.resultData['totalScore'] as num?)?.toDouble() ??
        widget.paper.totalScore.toDouble();
    _isPass = widget.resultData['isPass'] as bool? ?? (_score >= 60);
    _details = (widget.resultData['details'] as List<dynamic>?)
            ?.map((e) => AnswerDetail.fromJson(e as Map<String, dynamic>))
            .toList() ??
        [];
    _wrongCount = _details.where((d) => !d.isCorrect).length;
    // Map questions with details
    final detailMap = <int, AnswerDetail>{};
    for (final d in _details) {
      detailMap[d.questionId] = d;
    }
    // Keep original question order from paper
    for (final q in widget.paper.questions) {
      _questions.add(q);
    }
  }

  Color get _scoreColor => _score >= 60 ? AppColors.green : AppColors.red;

  String get _typeLabel {
    switch (widget.paperType ?? widget.paper.paperType) {
      case 'pre_test':
        return '摸底测验';
      case 'practice':
        return '定向补练卷';
      case 'final_test':
        return '终结考试';
      default:
        return '练习卷';
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('成绩报告')),
      backgroundColor: AppColors.background,
      body: ListView(
        padding: const EdgeInsets.all(AppSizes.padding),
        children: [
          _buildScoreCard(),
          const SizedBox(height: AppSizes.padding),
          _buildStatRow(),
          const SizedBox(height: AppSizes.padding),
          if (widget.paperType == 'final_test' && _score >= 60)
            _buildFinalCompare(),
          _buildAnalysisSection(),
          const SizedBox(height: AppSizes.padding),
          _buildQuestionList(),
          const SizedBox(height: 120),
        ],
      ),
      floatingActionButtonLocation: FloatingActionButtonLocation.centerFloat,
      floatingActionButton: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSizes.padding),
        child: SizedBox(
          width: double.infinity,
          height: 48,
          child: ElevatedButton(
            onPressed: () {
              // 返回首页
              Navigator.of(context).popUntil((route) => route.isFirst);
            },
            child: const Text('返回首页'),
          ),
        ),
      ),
    );
  }

  Widget _buildScoreCard() {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 28),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            _scoreColor.withOpacity(0.95),
            _scoreColor.withOpacity(0.7),
          ],
        ),
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
      ),
      child: Column(
        children: [
          Text(
            _isPass ? '🎯 及格通过' : '📝 继续努力',
            style: const TextStyle(
              color: Colors.white,
              fontSize: 14,
            ),
          ),
          const SizedBox(height: 8),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                _score.toStringAsFixed(0),
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 64,
                  fontWeight: FontWeight.bold,
                  height: 1,
                ),
              ),
              const SizedBox(width: 6),
              Text(
                '/ ${_totalScore.toStringAsFixed(0)}',
                style: const TextStyle(
                  color: Colors.white70,
                  fontSize: 20,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            decoration: BoxDecoration(
              color: Colors.white.withOpacity(0.2),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Text(
              _typeLabel,
              style: const TextStyle(color: Colors.white, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatRow() {
    return Row(
      children: [
        Expanded(
          child: _buildStatItem(
            label: '正确率',
            value: _details.isNotEmpty
                ? '${((_details.where((d) => d.isCorrect).length / _details.length) * 100).toStringAsFixed(1)}%'
                : '-',
            color: AppColors.blueLight,
            valueColor: AppColors.primary,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _buildStatItem(
            label: '错题数',
            value: '$_wrongCount 题',
            color: AppColors.redLight,
            valueColor: AppColors.red,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _buildStatItem(
            label: '答题数',
            value: '${_details.length} 题',
            color: AppColors.greenLight,
            valueColor: AppColors.green,
          ),
        ),
      ],
    );
  }

  Widget _buildStatItem({
    required String label,
    required String value,
    required Color color,
    required Color valueColor,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.bold,
              color: valueColor,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.gray),
          ),
        ],
      ),
    );
  }

  Widget _buildFinalCompare() {
    final preScore = (widget.resultData['preTestScore'] as num?)?.toDouble();
    if (preScore == null) return const SizedBox.shrink();
    final delta = _score - preScore;
    final up = delta >= 0;

    return Container(
      padding: const EdgeInsets.all(16),
      margin: const EdgeInsets.only(bottom: 16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
        border: Border.all(color: AppColors.divider),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            '📈 摸底 vs 终结 对比',
            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _buildCompareItem(
                  title: '摸底测验',
                  score: preScore,
                  color: AppColors.gray,
                ),
              ),
              const SizedBox(width: 12),
              Icon(up ? Icons.trending_up : Icons.trending_down,
                  color: up ? AppColors.green : AppColors.red, size: 28),
              const SizedBox(width: 12),
              Expanded(
                child: _buildCompareItem(
                  title: '终结考试',
                  score: _score,
                  color: AppColors.primary,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: up ? AppColors.greenLight : AppColors.redLight,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Text(
              '总体提升 ${up ? '+' : ''}${delta.toStringAsFixed(1)} 分，${up ? '继续保持！' : '还有提升空间'}',
              style: TextStyle(
                color: up ? AppColors.green : AppColors.red,
                fontSize: 13,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCompareItem({
    required String title,
    required double score,
    required Color color,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 14),
      decoration: BoxDecoration(
        color: color.withOpacity(0.08),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        children: [
          Text(
            score.toStringAsFixed(0),
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.bold,
              color: color,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            title,
            style: const TextStyle(fontSize: 12, color: AppColors.gray),
          ),
        ],
      ),
    );
  }

  Widget _buildAnalysisSection() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Row(
        children: [
          const Expanded(
            child: Text(
              '📄 答题详情',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
          ),
          TextButton(
            onPressed: () {
              setState(() => _showAnalysis = !_showAnalysis);
            },
            child: Text(
              _showAnalysis ? '收起解析' : '显示解析',
              style: const TextStyle(color: AppColors.primary),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildQuestionList() {
    if (_questions.isEmpty) {
      return const SizedBox.shrink();
    }

    return Column(
      children: List.generate(_questions.length, (index) {
        final q = _questions[index];
        final detail = _details.firstWhere(
          (d) => d.questionId == q.id,
          orElse: () => AnswerDetail(
            questionId: q.id,
            studentAnswer: '',
            correctAnswer: q.correctAnswer ?? '',
            isCorrect: false,
            score: 0,
            maxScore: q.score,
            analysis: q.analysis,
          ),
        );
        return _buildQuestionItem(index, q, detail);
      }),
    );
  }

  Widget _buildQuestionItem(int index, Question q, AnswerDetail d) {
    final isCode = q.type == 'code';
    final correct = d.isCorrect;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
        border: Border.all(
          color: correct ? AppColors.green.withOpacity(0.3) : AppColors.red.withOpacity(0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: correct ? AppColors.greenLight : AppColors.redLight,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  correct ? '✓ 正确' : '✗ 错误',
                  style: TextStyle(
                    color: correct ? AppColors.green : AppColors.red,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Text(
                '第 ${index + 1} 题 · ${q.typeLabel}',
                style: const TextStyle(fontSize: 13, color: AppColors.gray),
              ),
              const Spacer(),
              Text(
                '${d.score}/${d.maxScore} 分',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: correct ? AppColors.green : AppColors.red,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            q.content,
            style: const TextStyle(fontSize: 14, height: 1.5),
          ),
          if (_showAnalysis) ...[
            const SizedBox(height: 12),
            _buildAnswerRow(
              label: '你的答案',
              value: d.studentAnswer.isEmpty ? '(未作答)' : d.studentAnswer,
              color: correct ? AppColors.green : AppColors.red,
              isCode: isCode,
            ),
            const SizedBox(height: 8),
            _buildAnswerRow(
              label: '正确答案',
              value: d.correctAnswer,
              color: AppColors.green,
              isCode: isCode,
            ),
            if (isCode) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF8E1),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(Icons.lightbulb_outline,
                            size: 16, color: Color(0xFFFF9500)),
                        SizedBox(width: 4),
                        Text(
                          '代码修改建议',
                          style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFFFF9500)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      d.analysis ?? '请参考正确答案修改你的代码实现',
                      style: const TextStyle(fontSize: 13, height: 1.6),
                    ),
                  ],
                ),
              ),
            ] else if (d.analysis != null && d.analysis!.isNotEmpty) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.blueLight,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      '💡 解析',
                      style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: AppColors.primary),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      d.analysis!,
                      style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.dark,
                          height: 1.5),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }

  Widget _buildAnswerRow({
    required String label,
    required String value,
    required Color color,
    required bool isCode,
  }) {
    if (isCode) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 12, color: AppColors.gray)),
          const SizedBox(height: 4),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: color.withOpacity(0.08),
              borderRadius: BorderRadius.circular(6),
              border: Border.all(color: color.withOpacity(0.3)),
            ),
            child: Text(
              value.isEmpty ? '(无)' : value,
              style: TextStyle(
                fontFamily: 'monospace',
                fontSize: 12,
                color: value.isEmpty ? AppColors.gray : color,
              ),
            ),
          ),
        ],
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          '$label：',
          style: const TextStyle(fontSize: 13, color: AppColors.gray),
        ),
        Expanded(
          child: Text(
            value.isEmpty ? '(无)' : value,
            style: TextStyle(fontSize: 13, color: value.isEmpty ? AppColors.gray : color),
          ),
        ),
      ],
    );
  }
}
