import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { Layers, Plus, Edit2, Trash2, Check, X } from 'lucide-react';
import { Epic, getTaskEstimationMandays, formatEstimationMandays } from '../../types/index.ts';
import { ConfirmDeleteModal } from '../Modals/ConfirmDeleteModal.tsx';

export const EpicManagementView: React.FC = () => {
  const {
    activeProject,
    epics,
    workItems,
    createEpic,
    updateEpic,
    deleteEpic,
    setSelectedWorkItemId,
  } = useApp();

  const [newEpicName, setNewEpicName] = useState('');
  const [editingEpicId, setEditingEpicId] = useState<string | null>(null);
  const [editingEpicName, setEditingEpicName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [epicToDelete, setEpicToDelete] = useState<Epic | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEpicName.trim() || !activeProject) return;

    setIsSubmitting(true);
    await createEpic({
      ProjectID: activeProject.ProjectID,
      EpicName: newEpicName.trim(),
    });
    setNewEpicName('');
    setIsSubmitting(false);
  };

  const handleSaveEdit = async (epicId: string) => {
    if (!editingEpicName.trim()) return;
    await updateEpic(epicId, { EpicName: editingEpicName.trim() });
    setEditingEpicId(null);
  };

  const handleDelete = (epic: Epic) => {
    setEpicToDelete(epic);
  };

  const totalProjectSP = workItems
    .filter((w) => !w.IsArchived)
    .reduce((acc, w) => acc + (Number(w.StoryPoints) || 0), 0);
  const doneProjectSP = workItems
    .filter((w) => !w.IsArchived && w.Status === 'Done')
    .reduce((acc, w) => acc + (Number(w.StoryPoints) || 0), 0);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span>{activeProject?.ProjectName}</span>
            <span>/</span>
            <span className="text-blue-600 font-semibold">Epic Management</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-1">
            Simplified Epic Management
          </h1>
          <p className="text-xs text-slate-500">
            High-level initiative groupings. Only Epic ID and Epic Name are tracked.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-md bg-blue-600 text-white font-bold shadow-2xs">
            Total SP: {totalProjectSP} SP
          </span>
          <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
            Done: {doneProjectSP} SP
          </span>
        </div>
      </div>

      {/* Quick Add Epic */}
      <form
        onSubmit={handleCreate}
        className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex gap-3 items-center"
      >
        <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
          <Layers size={20} />
        </div>
        <input
          type="text"
          required
          placeholder="New Epic Name (e.g. Identity & Auth Modernization)..."
          value={newEpicName}
          onChange={(e) => setNewEpicName(e.target.value)}
          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden"
        />
        <button
          type="submit"
          disabled={isSubmitting || !newEpicName.trim()}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs rounded-md shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Plus size={14} />
          Create Epic
        </button>
      </form>

      {/* Epics List */}
      <div className="space-y-4">
        {epics.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
            No epics created yet for {activeProject?.ProjectName}. Create your first epic above!
          </div>
        ) : (
          epics.map((epic) => {
            const associatedItems = workItems.filter(
              (w) => w.EpicID === epic.EpicID && !w.IsArchived
            );
            const completedItems = associatedItems.filter((w) => w.Status === 'Done');

            // Epic progress calculated from associated work items
            const totalPoints = associatedItems.reduce((acc, w) => acc + (Number(w.StoryPoints) || 0), 0);
            const completedPoints = completedItems.reduce(
              (acc, w) => acc + (Number(w.StoryPoints) || 0),
              0
            );

            const progress =
              totalPoints > 0
                ? Math.round((completedPoints / totalPoints) * 100)
                : associatedItems.length > 0
                ? Math.round((completedItems.length / associatedItems.length) * 100)
                : 0;

            const isEditing = editingEpicId === epic.EpicID;

            return (
              <div
                key={epic.EpicID}
                className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden"
              >
                {/* Epic Header */}
                <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-purple-700 bg-purple-100 text-[10px] font-bold px-2 py-0.5 rounded">
                        {epic.EpicID}
                      </span>

                      {isEditing ? (
                        <div className="flex items-center gap-2 flex-1 max-w-sm">
                          <input
                            type="text"
                            value={editingEpicName}
                            onChange={(e) => setEditingEpicName(e.target.value)}
                            className="px-2 py-1 text-xs border border-blue-400 rounded bg-white w-full"
                          />
                          <button
                            onClick={() => handleSaveEdit(epic.EpicID)}
                            className="p-1 text-emerald-600 hover:text-emerald-800 cursor-pointer"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            onClick={() => setEditingEpicId(null)}
                            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <h3 className="font-bold text-slate-900 text-sm">{epic.EpicName}</h3>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 font-mono">
                      <span>{associatedItems.length} work items</span>
                      <span>&bull;</span>
                      <span>{totalPoints} Total Story Points</span>
                    </div>
                  </div>

                  {/* Progress & Actions */}
                  <div className="flex items-center gap-4">
                    <div className="w-36">
                      <div className="flex justify-between text-[11px] font-bold text-slate-700 mb-1">
                        <span>Progress</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-purple-600 h-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingEpicId(epic.EpicID);
                          setEditingEpicName(epic.EpicName);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
                        title="Edit Epic Name"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        onClick={() => handleDelete(epic)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-200/60 transition-colors cursor-pointer"
                        title="Delete Epic"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Nested Associated Items */}
                <div className="p-3 bg-white divide-y divide-slate-100">
                  {associatedItems.length === 0 ? (
                    <div className="text-xs text-slate-400 text-center py-3">
                      No work items assigned to this epic yet. You can attach epics when creating or editing work items.
                    </div>
                  ) : (
                    associatedItems.map((item) => (
                      <div
                        key={item.WorkItemID}
                        onClick={() => setSelectedWorkItemId(item.WorkItemID)}
                        className="py-2 px-2 flex items-center justify-between text-xs hover:bg-slate-50 rounded cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-mono text-[11px] text-slate-600 font-semibold">
                            {item.WorkItemID}
                          </span>
                          <span className="font-medium text-slate-900 truncate">
                            {item.Summary}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {(() => {
                            const mandays = getTaskEstimationMandays(item.Estimation);
                            return (
                              <span
                                title={
                                  mandays !== ''
                                    ? `Estimasi Mandays: ${formatEstimationMandays(mandays)}`
                                    : 'Belum ada Estimasi Mandays'
                                }
                                className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded font-mono font-bold whitespace-nowrap"
                              >
                                {mandays !== '' ? `${mandays} MD` : '- MD'}
                              </span>
                            );
                          })()}
                          <span className="font-semibold text-slate-700">{item.Status}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Confirm Delete Epic Modal */}
      <ConfirmDeleteModal
        isOpen={!!epicToDelete}
        title="Hapus Epic"
        itemCode={epicToDelete?.EpicID}
        itemName={epicToDelete?.EpicName || ''}
        description="Epic akan dihapus dari project ini. Seluruh Work Item (Story/Task/Bug) yang terkait tetap aman dan hanya referensi Epic-nya yang dilepas."
        confirmLabel="Hapus Epic"
        onConfirm={async () => {
          if (epicToDelete) {
            await deleteEpic(epicToDelete.EpicID);
          }
        }}
        onClose={() => setEpicToDelete(null)}
      />
    </div>
  );
};
