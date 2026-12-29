import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import 'features/todos/bloc/todo_bloc.dart';
import 'features/todos/bloc/todo_event.dart';
import 'features/todos/pages/todo_page.dart';
import 'features/todos/repositories/todo_repository.dart';

class TodoApp extends StatelessWidget {
  const TodoApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Todo App',
      theme: ThemeData(
        colorSchemeSeed: Colors.blue,
        useMaterial3: true,
      ),
      home: BlocProvider(
        create: (_) => TodoBloc(TodoRepository())
           ..add(TodoLoadRequested()),
        child: const TodoPage(),
        ),
    );
  }
}