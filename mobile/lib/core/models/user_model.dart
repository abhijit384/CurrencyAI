class UserModel {
  final String id;
  final String name;
  final String email;
  final bool emailVerified;
  final String? phoneNumber;
  final String? dateOfBirth;

  bool get hasRequiredProfileDetails =>
      (phoneNumber ?? '').trim().isNotEmpty &&
      (dateOfBirth ?? '').trim().isNotEmpty;

  UserModel({
    required this.id,
    required this.name,
    required this.email,
    required this.emailVerified,
    this.phoneNumber,
    this.dateOfBirth,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    return UserModel(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      email: json['email'] as String? ?? '',
      emailVerified: json['emailVerified'] as bool? ?? false,
      phoneNumber: json['phoneNumber'] as String?,
      dateOfBirth: json['dateOfBirth'] as String?,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name,
      'email': email,
      'emailVerified': emailVerified,
      'phoneNumber': phoneNumber,
      'dateOfBirth': dateOfBirth,
    };
  }

  UserModel copyWith({String? name, String? phoneNumber, String? dateOfBirth}) {
    return UserModel(
      id: id,
      name: name ?? this.name,
      email: email,
      emailVerified: emailVerified,
      phoneNumber: phoneNumber ?? this.phoneNumber,
      dateOfBirth: dateOfBirth ?? this.dateOfBirth,
    );
  }
}
