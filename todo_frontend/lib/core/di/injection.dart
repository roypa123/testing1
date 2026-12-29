import 'package:dio/dio.dart';
import 'package:get_it/get_it.dart';

import '../../features/todos/bloc/todo_bloc.dart';
import '../../features/todos/repositories/todo_repository.dart';
import '../network/dio_client.dart';

final GetIt getIt = GetIt.instance;

void setupDependencies() {
  // One shared instance, created on first use.
  getIt.registerLazySingleton<Dio>(() => DioClient.dio);
  getIt.registerLazySingleton<TodoRepository>(
    () => TodoRepository(getIt<Dio>()),
  );

  // A new instance each time, because BlocProvider closes the bloc it creates.
  getIt.registerFactory<TodoBloc>(() => TodoBloc(getIt<TodoRepository>()));
}



