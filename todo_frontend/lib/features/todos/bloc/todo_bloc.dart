import 'package:flutter_bloc/flutter_bloc.dart';

import '../models/todo_model.dart';
import '../repositories/todo_repository.dart';
import 'todo_event.dart';
import 'todo_state.dart';

class TodoBloc extends Bloc<TodoEvent, TodoState> {
  final TodoRepository repository;

  TodoBloc(this.repository) : super(const TodoState()) {
    on<TodoLoadRequested>(_onLoadTodos);
    on<TodoCreateRequested>(_onCreateTodo);
    on<TodoUpdateRequested>(_onUpdateTodo);
    on<TodoDeleteRequested>(_onDeleteTodo);
    on<TodoSearchChanged>(_onSearchChanged);
    on<TodoFilterChanged>(_onFilterChanged);
  }

  Future<void> _onLoadTodos(
    TodoLoadRequested event,
    Emitter<TodoState> emit,
  ) async {
    emit(state.copyWith(status: TodoStatus.loading, clearError: true));

    try {
      final todos = await repository.getTodos();
      print(todos);

      emit(
        state.copyWith(
          todos: todos,
          status: TodoStatus.success,
          clearError: true,
        ),
      );
    } catch (e) {
      emit(
        state.copyWith(status: TodoStatus.failure, errorMessage: e.toString()),
      );
    }
  }

  Future<void> _onCreateTodo(
    TodoCreateRequested event,
    Emitter<TodoState> emit,
  ) async {
    try {
      final todo = await repository.createTodo(event.title);

      emit(state.copyWith(todos: [...state.todos, todo], clearError: true));
    } catch (e) {
      emit(state.copyWith(errorMessage: e.toString()));
    }
  }

  Future<void> _onUpdateTodo(
    TodoUpdateRequested event,
    Emitter<TodoState> emit,
  ) async {
    try {
      final updatedTodo = await repository.updateTodo(
        event.id,
        completed: event.completed,
      );

      final updatedTodos = state.todos.map((todo) {
        return todo.id == event.id ? updatedTodo : todo;
      }).toList();

      emit(state.copyWith(todos: updatedTodos, clearError: true));
    } catch (e) {
      emit(state.copyWith(errorMessage: e.toString()));
    }
  }

  Future<void> _onDeleteTodo(
    TodoDeleteRequested event,
    Emitter<TodoState> emit,
  ) async {
    try {
      await repository.deleteTodo(event.id);

      final updatedTodos = state.todos
          .where((todo) => todo.id != event.id)
          .toList();

      emit(state.copyWith(todos: updatedTodos, clearError: true));
    } catch (e) {
      emit(state.copyWith(errorMessage: e.toString()));
    }
  }

  void _onSearchChanged(TodoSearchChanged event, Emitter<TodoState> emit) {
    emit(state.copyWith(searchQuery: event.query));
  }

  void _onFilterChanged(TodoFilterChanged event, Emitter<TodoState> emit) {
    emit(state.copyWith(filter: event.filter));
  }
}
