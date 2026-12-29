
import 'package:flutter/material.dart';
import '../bloc/todo_event.dart';


class TodoFilterWidget extends StatelessWidget {

  final TodoFilter selectedFilter;
  final ValueChanged<TodoFilter> onChanged;

  const TodoFilterWidget({
     super.key,
     required this.selectedFilter,
     required this.onChanged,
  });


  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 0,
      children: TodoFilter.values.map((filter){
        return ChoiceChip(
          label: Text(filter.name.toUpperCase()), 
          selected: selectedFilter == filter,
          onSelected: (_) => onChanged(filter),
          );
      }).toList(),

    );
  }
}

