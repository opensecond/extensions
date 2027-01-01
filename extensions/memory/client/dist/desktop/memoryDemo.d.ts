/** Teammate cast role names rendered by Memory desktop views. */
export type MemoryTeammateRole = "lead" | "coder" | "scout" | "everyday" | "guard";
/** Demo memory fixture for browser preview (`?demo=1`). A real workspace never shows this. */
export declare const W3_DEMO_MEMORY: {
    readonly confirm: readonly [{
        readonly id: "c1";
        readonly text: "The team offsite moves to March 12";
        readonly from: "From Maya’s email · today";
    }, {
        readonly id: "c2";
        readonly text: "You’ll present the launch at the offsite";
        readonly from: "From Priya in #calico-launch · yesterday";
    }];
    readonly always: readonly [{
        readonly id: "a1";
        readonly label: "You";
        readonly text: "Product lead at Northstar, lives in Seattle";
        readonly pinned: true;
    }, {
        readonly id: "a2";
        readonly label: "Home";
        readonly text: "Partner Sam. Rent $1,850, due the 1st";
        readonly pinned: true;
    }, {
        readonly id: "a3";
        readonly label: "Work";
        readonly text: "Prefers short replies, numbers after the trend";
        readonly pinned: false;
    }, {
        readonly id: "a4";
        readonly label: "Now";
        readonly text: "Billing launch ships Feb 28";
        readonly pinned: false;
    }];
    readonly learned: readonly [{
        readonly id: 1;
        readonly role: "everyday";
        readonly text: "Shorter replies before 10 AM";
        readonly from: "From how you answered last week";
        readonly day: 9;
    }, {
        readonly id: 2;
        readonly role: "scout";
        readonly text: "Ask before booking anything over $200";
        readonly from: "From your correction on the Toronto hotel";
        readonly day: 3;
    }];
    readonly week: "Learned 6 new things and used your memory in 41 replies. 2 things need a check.";
    readonly teammates: readonly [{
        readonly role: "coder";
        readonly name: "Coder";
        readonly notes: 12;
    }, {
        readonly role: "scout";
        readonly name: "Scout";
        readonly notes: 8;
    }, {
        readonly role: "everyday";
        readonly name: "Everyday";
        readonly notes: 15;
    }, {
        readonly role: "guard";
        readonly name: "Guard";
        readonly notes: 4;
    }];
    readonly privateChat: "#private";
};
