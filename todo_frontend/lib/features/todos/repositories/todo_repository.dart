import 'package:dio/dio.dart';

import '../../../core/network/dio_client.dart';
import '../models/todo_model.dart';

class TodoRepository {
  final Dio _dio = DioClient.dio;

  Future<List<TodoModel>> getTodos() async {
    try {
      final response = await _dio.get('/todos');

      return (response.data as List)
          .map((json) => TodoModel.fromJson(json))
          .toList();
    } on DioException catch (e) {
      throw Exception(e.response?.data?['message'] ?? 'Failed to fetch todos');
    }
  }

  Future<TodoModel> createTodo(String title) async {
    try {
      final response = await _dio.post('/todos', data: {'title': title});

      return TodoModel.fromJson(response.data);
    } on DioException catch (e) {
      throw Exception(e.response?.data?['message'] ?? 'Failed to create todo');
    }
  }

  Future<TodoModel> updateTodo(int id, {required bool completed}) async {
    try {
      final response = await _dio.patch(
        '/todo/$id',
        data: {'completed': completed},
      );

      return TodoModel.fromJson(response.data);
    } on DioException catch (e) {
      throw Exception(e.response?.data?['message'] ?? 'Failed to update todo');
    }
  }

  Future<void> deleteTodo(int id) async {
    try {
      await _dio.delete('/todos/$id');
    } on DioException catch (e) {
      throw Exception(e.response?.data?['message'] ?? 'Failed to delete todo');
    }
  }

  ////////////////////////
}
