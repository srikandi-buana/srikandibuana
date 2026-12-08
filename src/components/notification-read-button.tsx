"use client";

import { useActionState } from "react";
import { markTaskNotificationRead } from "@/app/actions/notifications";

export function NotificationReadButton({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(markTaskNotificationRead, { message: "" });
  return <form action={action}>
    <input type="hidden" name="taskId" value={taskId} />
    <button disabled={pending} className="sb-btn sb-btn-outline" type="submit">
      {pending ? "Menyimpan…" : "Tandai dibaca"}
    </button>
    <p role="status" className="mt-1 text-xs text-muted">{state.message}</p>
  </form>;
}
