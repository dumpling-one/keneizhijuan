import 'question.dart';

class Paper {
  final int id;
  final String title;
  final String paperType; // pre_test, practice, final_test
  final int? studentId; // personal practice paper
  final List<Question> questions;
  final int duration; // minutes
  final DateTime? createdAt;
  final DateTime? updatedAt;

  Paper({
    required this.id,
    required this.title,
    required this.paperType,
    this.studentId,
    this.questions = const [],
    this.duration = 60,
    this.createdAt,
    this.updatedAt,
  });

  factory Paper.fromJson(Map<String, dynamic> json) {
    return Paper(
      id: json['id'] as int,
      title: json['title'] as String? ?? '',
      paperType: json['paperType'] as String? ?? 'pre_test',
      studentId: json['studentId'] as int?,
      questions: (json['questions'] as List<dynamic>?)
              ?.map((e) => Question.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
      duration: json['duration'] as int? ?? 60,
      createdAt: json['createdAt'] != null
          ? DateTime.parse(json['createdAt'] as String)
          : null,
      updatedAt: json['updatedAt'] != null
          ? DateTime.parse(json['updatedAt'] as String)
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'paperType': paperType,
        'studentId': studentId,
        'duration': duration,
      };

  int get totalScore => questions.fold<int>(0, (sum, q) => sum + q.score);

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
