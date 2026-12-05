import 'question.dart';

class AnswerDetail {
  final int questionId;
  final String studentAnswer;
  final String correctAnswer;
  final bool isCorrect;
  final int score;
  final int maxScore;
  final String? analysis;

  AnswerDetail({
    required this.questionId,
    required this.studentAnswer,
    required this.correctAnswer,
    required this.isCorrect,
    required this.score,
    required this.maxScore,
    this.analysis,
  });

  factory AnswerDetail.fromJson(Map<String, dynamic> json) {
    return AnswerDetail(
      questionId: json['questionId'] as int,
      studentAnswer: json['studentAnswer'] as String? ?? '',
      correctAnswer: json['correctAnswer'] as String? ?? '',
      isCorrect: json['isCorrect'] as bool? ?? false,
      score: json['score'] as int? ?? 0,
      maxScore: json['maxScore'] as int? ?? 0,
      analysis: json['analysis'] as String?,
    );
  }
}

class Record {
  final int id;
  final int paperId;
  final String paperTitle;
  final String paperType;
  final double score;
  final double totalScore;
  final bool isPass;
  final DateTime submittedAt;
  final List<AnswerDetail> details;
  final PaperSnapshot? paperSnapshot;

  Record({
    required this.id,
    required this.paperId,
    required this.paperTitle,
    required this.paperType,
    required this.score,
    required this.totalScore,
    required this.isPass,
    required this.submittedAt,
    this.details = const [],
    this.paperSnapshot,
  });

  factory Record.fromJson(Map<String, dynamic> json) {
    return Record(
      id: json['id'] as int,
      paperId: json['paperId'] as int,
      paperTitle: json['paperTitle'] as String? ?? '',
      paperType: json['paperType'] as String? ?? '',
      score: (json['score'] as num?)?.toDouble() ?? 0,
      totalScore: (json['totalScore'] as num?)?.toDouble() ?? 100,
      isPass: json['isPass'] as bool? ?? false,
      submittedAt: json['submittedAt'] != null
          ? DateTime.parse(json['submittedAt'] as String)
          : DateTime.now(),
      details: (json['details'] as List<dynamic>?)
              ?.map((e) => AnswerDetail.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
      paperSnapshot: json['paperSnapshot'] != null
          ? PaperSnapshot.fromJson(json['paperSnapshot'] as Map<String, dynamic>)
          : null,
    );
  }

  double get percentage =>
      totalScore > 0 ? (score / totalScore) * 100 : 0;

  String get typeLabel {
    switch (paperType) {
      case 'pre_test':
        return '摸底测验';
      case 'practice':
        return '定向补练';
      case 'final_test':
        return '终结考试';
      default:
        return '练习卷';
    }
  }
}

class PaperSnapshot {
  final List<Question> questions;

  PaperSnapshot({required this.questions});

  factory PaperSnapshot.fromJson(Map<String, dynamic> json) {
    return PaperSnapshot(
      questions: (json['questions'] as List<dynamic>?)
              ?.map((e) => Question.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
    );
  }
}
