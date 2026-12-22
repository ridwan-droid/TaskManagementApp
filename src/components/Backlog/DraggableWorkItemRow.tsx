import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { WorkItem } from '../../types/index.ts';
import { WorkItemRow } from './WorkItemRow.tsx';

export const DraggableWorkItemRow: React.FC<{
  item: WorkItem;
  onOpenCreateSubtask?: (parentTaskId: string) => void;
}> = ({ item, onOpenCreateSubtask }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.WorkItemID,
    data: { item },
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 50,
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${isDragging ? 'opacity-40 shadow-xl ring-2 ring-blue-500 rounded' : ''}`}
    >
      <WorkItemRow
        item={item}
        dragHandleProps={{ ...attributes, ...listeners }}
        onOpenCreateSubtask={onOpenCreateSubtask}
      />
    </div>
  );
};
