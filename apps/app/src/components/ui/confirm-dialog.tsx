import { AlertDialog } from "panelui-web/alert-dialog";
import type { AlertDialogTone } from "panelui-web/alert-dialog";
import type { ReactNode } from "react";

interface ConfirmDialogProps {
    action: ReactNode;
    actionClassName?: string;
    body: ReactNode;
    bodyClassName?: string;
    cancel: ReactNode;
    onAction: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    title: ReactNode;
    titleClassName?: string;
    tone?: AlertDialogTone;
}

export function ConfirmDialog({
    action,
    actionClassName,
    body,
    bodyClassName,
    cancel,
    onAction,
    onOpenChange,
    open,
    title,
    titleClassName,
    tone,
}: ConfirmDialogProps) {
    return (
        <AlertDialog onOpenChange={onOpenChange} open={open}>
            <AlertDialog.Content className="app-shell ph-no-capture" tone={tone}>
                <AlertDialog.Title className={titleClassName}>{title}</AlertDialog.Title>
                <AlertDialog.Description className={bodyClassName}>{body}</AlertDialog.Description>
                <AlertDialog.Footer>
                    <AlertDialog.Cancel>{cancel}</AlertDialog.Cancel>
                    <AlertDialog.Action className={actionClassName} onClick={onAction}>
                        {action}
                    </AlertDialog.Action>
                </AlertDialog.Footer>
            </AlertDialog.Content>
        </AlertDialog>
    );
}
