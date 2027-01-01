/** The message a reply answered: the last one from the person (or an event) before it. */
export function promptOf(chat, answerId) {
    if (!chat)
        return null;
    let prompt = null;
    for (const msg of chat) {
        if (msg.id >= answerId)
            break;
        if (msg.mine || msg.event)
            prompt = msg.id;
    }
    return prompt;
}
