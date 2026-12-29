import 'package:equatable/equatable.dart';
import 'package:todo_frontend/features/todos/bloc/todo_event.dart';

import '../models/todo_model.dart';

enum TodoStatus { initial, loading, success, failure }

class TodoState extends Equatable {
  final List<TodoModel> todos;
  final TodoStatus status;
  final TodoFilter filter;
  final String searchQuery;
  final String? errorMessage;

  const TodoState({
    this.todos = const [],
    this.status = TodoStatus.initial,
    this.filter = TodoFilter.all,
    this.searchQuery = '',
    this.errorMessage,
  });

  List<TodoModel> get filteredTodos {
    return todos.where((todo) {
      final matchSearch = todo.title.toLowerCase().contains(
        searchQuery.toLowerCase(),
      );

      final matchesFilter = switch (filter) {
        TodoFilter.all => true,
        TodoFilter.active => !todo.completed,
        TodoFilter.completed => todo.completed,
      };

      return matchSearch && matchesFilter;
    }).toList();
  }

  int get totalCount => todos.length;

  int get completedCount =>
       todos.where((todo)=>todo.completed).length;

  int get activeCount => 
       todos.where((todo)=> !todo.completed).length;  

  TodoState copyWith({
    List<TodoModel>? todos,
    TodoStatus? status,
    TodoFilter? filter,
    String? searchQuery,
    String? errorMessage,
    bool clearError = false,
  }){
      return TodoState(
        todos: todos ?? this.todos,
        status: status ?? this.status,
        filter: filter ?? this.filter,
        searchQuery: searchQuery ?? this.searchQuery,
        errorMessage: clearError? null : errorMessage ?? this.errorMessage,


      );
  }  

  @override
  List<Object?> get props => [
      todos,
      status,
      filter,
      searchQuery,
      errorMessage,
  ]; 



}
