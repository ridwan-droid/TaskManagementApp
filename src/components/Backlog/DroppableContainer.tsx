import React from 'react';
import { useDroppable } from '@dnd-kit/core';

export const DroppableContainer: React.FC<{
  id: string;
  className?: string;
  children: React.ReactNode;
}> = ({ id, className = '', children }) => {
  const { isOver, setNodeRef } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`${className} transition-colors ${
        isOver ? 'bg-blue-50/60 ring-2 ring-blue-400 ring-inset rounded-lg' : ''
      }`}
    >
      {children}
    </div>
  );
};
