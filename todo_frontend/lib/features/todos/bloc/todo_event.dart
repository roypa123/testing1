import 'package:equatable/equatable.dart';

abstract class TodoEvent extends Equatable {
  const TodoEvent();

  @override
  List<Object?> get props => [];

}

class TodoLoadRequested extends TodoEvent {}

class TodoCreateRequested extends TodoEvent {
  final String title;

  const TodoCreateRequested(this.title);

  @override
  List<Object?> get props => [title];
}


class TodoUpdateRequested extends TodoEvent {
  final int id;
  final bool completed;

  const TodoUpdateRequested({
    required this.id,
    required this.completed
  });

  @override
  List<Object?> get props => [id, completed];

}

class TodoDeleteRequested extends TodoEvent {
  final int id;
  
  const TodoDeleteRequested(this.id);


  @override
  List<Object?> get props => [id];

}

class TodoSearchChanged extends TodoEvent {
  final String query;

  const TodoSearchChanged(this.query);

  @override
  List<Object?> get props => [query];
}


class TodoFilterChanged extends TodoEvent {
  final TodoFilter filter;

  const TodoFilterChanged(this.filter);

  @override
  List<Object> get props => [filter];
}


enum TodoFilter {
  all,
  active,
  completed
}