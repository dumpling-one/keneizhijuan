class Course {
  final int id;
  final String name;
  final String code;
  final String? description;
  final String? teacher;
  final String? cover;

  Course({
    required this.id,
    required this.name,
    required this.code,
    this.description,
    this.teacher,
    this.cover,
  });

  factory Course.fromJson(Map<String, dynamic> json) {
    return Course(
      id: json['id'] as int,
      name: json['name'] as String? ?? '',
      code: json['code'] as String? ?? '',
      description: json['description'] as String?,
      teacher: json['teacher'] as String?,
      cover: json['cover'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'code': code,
        'description': description,
        'teacher': teacher,
        'cover': cover,
      };
}
