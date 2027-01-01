import { startTransition, type FormEvent } from 'react';

/**
 * onSubmit for a form that is still being typed in while the server answers. React empties a form with an `action` when the
 * action ends; controlled fields get their text back, but Safari then drops the selection and a running Korean or Japanese
 * composition is cut. Calling the action from here leaves the fields alone. Keep `action` on the form as well: PendingButton
 * goes on showing that the form is busy.
 */
export const keepTyping = (action: (form: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  startTransition(() => action(form));
};
