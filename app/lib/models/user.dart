class User {
  final int id;
  final String account;
  final String role;
  final String name;
  final String? avatar;

  User({
    required this.id,
    required this.account,
    required this.role,
    required this.name,
    this.avatar,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'] as int,
      account: json['account'] as String,
      role: json['role'] as String? ?? 'student',
      name: json['name'] as String? ?? json['account'] as String,
      avatar: json['avatar'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'account': account,
        'role': role,
        'name': name,
        'avatar': avatar,
      };
}
