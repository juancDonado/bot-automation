import { screen, waitFor } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/**
 * Picks `option` in a SelectMenu (the portal's select): waits until it can be used (its
 * options may still be loading), opens it and clicks the option.
 */
export async function chooseOption(user: UserEvent, trigger: HTMLElement, option: string | RegExp): Promise<void> {
  await waitFor(() => expect(trigger).toBeEnabled());
  await user.click(trigger);
  await user.click(await screen.findByRole('menuitemradio', { name: option }));
}
