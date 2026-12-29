import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:todo_frontend/features/todos/widgets/todo_filter.dart';
import 'package:todo_frontend/features/todos/widgets/todo_item.dart';

import '../bloc/todo_bloc.dart';
import '../bloc/todo_event.dart';
import '../bloc/todo_state.dart';

class TodoPage extends StatefulWidget {
  const new({super.key});

  @override
  State<TodoPage> createState() => _TodoPageState();
}

class _TodoPageState extends State<TodoPage> {
  final titleController = TextEditingController();

  @override
  void dispose() {
    titleController.dispose();
    super.dispose();
  }

  void addTodo() {
    final title = titleController.text.trim();

    if (title.isEmpty) return;

    context.read<TodoBloc>().add(TodoCreateRequested(title));

    titleController.clear();
  }

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<TodoBloc, TodoState>(
      listenWhen: (previous, current) =>
          previous.errorMessage != current.errorMessage &&
          current.errorMessage != null,
      listener: (context, state) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(state.errorMessage!),
            backgroundColor: Colors.red,
          ),
        );
      },
      builder: (context, state) {
        final bloc = context.read<TodoBloc>();

        return Scaffold(
          appBar: AppBar(
            title: const Text('My Todo List'),
            actions: [
              IconButton(
                onPressed: () {
                  bloc.add(TodoLoadRequested());
                },
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
          body: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: titleController,
                        decoration: const InputDecoration(
                          hintText: 'Enter your task...',
                          border: OutlineInputBorder(),
                        ),
                        onSubmitted: (_) => addTodo(),
                      ),
                    ),
                    const SizedBox(width: 10),
                    ElevatedButton(
                      onPressed: addTodo,
                      child: const Text('Add'),
                    ),
                  ],
                ),

                const SizedBox(height: 20),

                TextField(
                  decoration: const InputDecoration(
                    hintText: 'Search todos...',
                    prefixIcon: Icon(Icons.search),
                    border: OutlineInputBorder(),
                  ),
                  onChanged: (value) {
                    bloc.add(TodoSearchChanged(value));
                  },
                ),

                const SizedBox(height: 20),

                TodoFilterWidget(
                  selectedFilter: state.filter,
                  onChanged: (filter) {
                    bloc.add(TodoFilterChanged(filter));
                  },
                ),

                const SizedBox(height: 20),

                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Total : ${state.totalCount}'),
                    Text('Active: ${state.activeCount}'),
                    Text('Completed: ${state.completedCount}'),
                  ],
                ),

                const Divider(height: 30),

                Expanded(child: _buildTodoList(state, bloc)),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildTodoList(TodoState state, TodoBloc bloc) {
    if (state.status == TodoStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (state.status == TodoStatus.failure) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Failed to load todos'),
            const SizedBox(height: 10),
            ElevatedButton(
              onPressed: () {
                bloc.add(TodoLoadRequested());
              },
              child: const Text('Retry'),
            ),
          ],
        ),
      );
    }

    final todos = state.filteredTodos;

    if (todos.isEmpty) {
      return const Center(child: Text('No todos found'));
    }

    return ListView.builder(
      itemCount: todos.length,
      itemBuilder: (context, index) {
        final todo = todos[index];

        return TodoItem(
          todo: todo,
          onToggle: () {
            bloc.add(
              TodoUpdateRequested(id: todo.id, completed: !todo.completed),
            );
          },
          onDelete: () {
            bloc.add(TodoDeleteRequested(todo.id));
          },
        );
      },
    );
  }
}
