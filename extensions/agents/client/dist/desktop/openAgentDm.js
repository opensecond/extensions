import { agentDmRoomId } from "./liveAgents.js";
/**
 * Opens an Agent's private 1:1 `direct` DM room, lazily calling `POST /api/agents/{id}/dm`
 * when `dmRoomId` is null or when spinning out a bounded Thread under the DM.
 */
export async function openOrCreateAgentDm(host, agent, options = {}) {
    const existingDmId = agentDmRoomId(agent);
    if (!options.spinOutThread && !options.message && existingDmId != null) {
        host.openRoom(existingDmId);
        return { agentId: agent.id, dmRoomId: existingDmId, created: false };
    }
    if (host.preview || !host.openDm) {
        const fallbackRoom = existingDmId ?? 1;
        host.openRoom(fallbackRoom);
        return { agentId: agent.id, dmRoomId: fallbackRoom, created: false };
    }
    const res = await host.openDm(agent.id, {
        ...(options.message ? { message: options.message } : {}),
        ...(options.spinOutThread ? { spinOutThread: options.spinOutThread } : {}),
    });
    if (host.refreshRoomState) {
        await host.refreshRoomState(res.dmRoomId ?? undefined).catch(() => undefined);
    }
    if (res.dmRoomId != null) {
        host.openRoom(res.dmRoomId);
    }
    if (res.threadId != null && host.openThread) {
        host.openThread({
            kind: "threadRoom",
            threadRoomId: res.threadId,
            ...(res.dmRoomId != null ? { hostRoomId: res.dmRoomId } : {}),
        });
    }
    return res;
}
