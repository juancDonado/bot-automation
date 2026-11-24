import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '@/application/errors';
import { QUICK_REPLY_TITLE_MAX, type QuickReply, type QuickReplyInput } from '@/domain/quick-reply';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { Button } from '@/ui/components/ui/button';
import { Input } from '@/ui/components/ui/input';
import { Textarea } from '@/ui/components/ui/textarea';
import { cn } from '@/ui/lib/cn';
import { useServices } from '@/ui/services-context';
import { quickRepliesKey } from './use-quick-replies';

const SAVE_FAILED = 'No pudimos guardar la respuesta rápida. Probá de nuevo.';

interface QuickRepliesPanelProps {
  tenantId: string;
  /** Already filtered by the search (or by what follows "/" in the draft). */
  matches: readonly QuickReply[];
  loading: boolean;
  failed: boolean;
  /** Highlighted row, chosen with Enter from the reply box. */
  activeIndex: number;
  /** Search box of the ⚡ button; absent when the "/" shortcut filters. */
  search?: { value: string; onChange: (value: string) => void };
  onPick: (reply: QuickReply) => void;
  onClose: () => void;
}

/** List above the reply box: pick a quick reply, or create, edit and delete them in place. */
export function QuickRepliesPanel({
  tenantId,
  matches,
  loading,
  failed,
  activeIndex,
  search,
  onPick,
  onClose,
}: QuickRepliesPanelProps) {
  const [editing, setEditing] = useState<QuickReply | 'new' | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const { quickReplies } = useServices();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: quickRepliesKey(tenantId) });
  const remove = useMutation({
    mutationFn: (id: string) => quickReplies.remove(tenantId, id),
    onSettled: () => {
      setConfirmingDelete(null);
      return refresh();
    },
  });

  if (editing !== null) {
    return (
      <QuickReplyForm
        tenantId={tenantId}
        reply={editing === 'new' ? null : editing}
        onDone={() => {
          setEditing(null);
          void refresh();
        }}
      />
    );
  }

  return (
    <div className="rounded-lg border bg-card shadow-card">
      <div className="flex items-center gap-2 border-b px-2.5 py-1.5">
        {search ? (
          <label className="flex flex-1 items-center gap-2">
            <Search className="h-3.5 w-3.5 flex-none text-muted-foreground" aria-hidden />
            <input
              type="search"
              aria-label="Buscar respuesta rápida"
              placeholder="Buscar respuesta rápida…"
              className="h-7 w-full bg-transparent text-sm outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
              autoFocus
            />
          </label>
        ) : (
          <p className="flex-1 text-xs text-muted-foreground">Respuestas rápidas · ↑↓ para elegir, Enter para usar</p>
        )}
        <Button size="sm" variant="ghost" onClick={() => setEditing('new')}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Nueva respuesta
        </Button>
        <button
          type="button"
          aria-label="Cerrar respuestas rápidas"
          className="rounded p-1 text-muted-foreground hover:bg-accent"
          onClick={onClose}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      {loading ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">Cargando…</p>
      ) : failed ? (
        <p className="px-3 py-2.5 text-sm text-destructive">No pudimos cargar las respuestas rápidas.</p>
      ) : matches.length === 0 ? (
        <p className="px-3 py-2.5 text-sm text-muted-foreground">
          {search?.value || !search ? 'Ninguna coincide.' : 'Todavía no hay respuestas rápidas: creá la primera.'}
        </p>
      ) : (
        <ul aria-label="Respuestas rápidas" className="max-h-48 overflow-y-auto p-1">
          {matches.map((reply, index) => (
            <li
              key={reply.id}
              className={cn('group flex items-center gap-1 rounded-md', index === activeIndex && 'bg-accent')}
            >
              {confirmingDelete === reply.id ? (
                <div className="flex flex-1 items-center justify-between gap-2 px-2.5 py-1.5 text-sm">
                  <span>¿Borrar «{reply.title}» para todo el equipo?</span>
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(null)}>
                      No
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(reply.id)}
                    >
                      Borrar
                    </Button>
                  </span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label={`Insertar ${reply.title}`}
                    className="min-w-0 flex-1 rounded-md px-2.5 py-1.5 text-left hover:bg-accent"
                    onClick={() => onPick(reply)}
                  >
                    <span className="block truncate text-sm font-medium">{reply.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{reply.body}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Editar ${reply.title}`}
                    className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={() => setEditing(reply)}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`Borrar ${reply.title}`}
                    className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-destructive"
                    onClick={() => setConfirmingDelete(reply.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function QuickReplyForm({
  tenantId,
  reply,
  onDone,
}: {
  tenantId: string;
  reply: QuickReply | null;
  onDone: () => void;
}) {
  const { quickReplies } = useServices();
  const [title, setTitle] = useState(reply?.title ?? '');
  const [body, setBody] = useState(reply?.body ?? '');
  const save = useMutation({
    mutationFn: (input: QuickReplyInput) =>
      reply ? quickReplies.update(tenantId, reply.id, input) : quickReplies.create(tenantId, input),
    onSuccess: onDone,
  });
  const error =
    save.error instanceof ApiError && save.error.message ? save.error.message : save.isError ? SAVE_FAILED : null;

  return (
    <form
      aria-label={reply ? 'Editar respuesta rápida' : 'Nueva respuesta rápida'}
      className="grid gap-2.5 rounded-lg border bg-card p-3 shadow-card"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ title: title.trim(), body: body.trim() });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="Título">
        <Input
          className="h-9"
          maxLength={QUICK_REPLY_TITLE_MAX}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          autoFocus
        />
      </Field>
      <Field label="Texto">
        <Textarea className="min-h-16" rows={3} value={body} onChange={(event) => setBody(event.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button
          size="sm"
          type="submit"
          aria-label="Guardar respuesta"
          disabled={save.isPending || !title.trim() || !body.trim()}
        >
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  );
}
