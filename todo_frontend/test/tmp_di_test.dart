import 'package:flutter_test/flutter_test.dart';
import 'package:todo_frontend/app.dart';
import 'package:todo_frontend/core/di/injection.dart';
import 'package:todo_frontend/features/todos/models/todo_model.dart';
import 'package:todo_frontend/features/todos/repositories/todo_repository.dart';
class Fake implements TodoRepository {
  @override
  Future<List<TodoModel>> getTodos() async => [const TodoModel(id: 1, title: 'from fake', completed: false)];
  @override
  dynamic noSuchMethod(Invocation i) => super.noSuchMethod(i);
}
void main() {
  setUp(setupDependencies);
  tearDown(getIt.reset);
  test('live get', () async => expect(await getIt<TodoRepository>().getTodos(), isNotEmpty));
  testWidgets('app shows todos', (t) async {
    getIt.unregister<TodoRepository>();
    getIt.registerSingleton<TodoRepository>(Fake());
    await t.pumpWidget(const TodoApp());
    await t.pumpAndSettle();
    expect(find.text('from fake'), findsOneWidget);
  });
}
