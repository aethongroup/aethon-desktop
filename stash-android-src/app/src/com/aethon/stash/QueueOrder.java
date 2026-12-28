package com.aethon.stash;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Which queued download starts next.
 *
 * Named QueueOrder and not Queue: java.util.Queue is a different thing, and a class that shadows it turns
 * every `import java.util.*` in this tree into an ambiguity the compiler reports at the call site.
 *
 * The stored list is a queue, and the order it is stored in is not the order it runs in. A new task goes to
 * the top of the list so the person sees what they just asked for; pump() then walked that same list, so the
 * newest link was always the next one to run. Paste ten links and the tenth starts first while the first
 * waits behind nine downloads. The order the person asked in is the order to work in, and a task that says
 * it matters more goes ahead of that.
 *
 * Pure on purpose: it reads the tasks and returns a new order, so the rule is testable without a device, a
 * service or a thread. pump() walks what this returns and keeps its own skips - a retry that is not due yet,
 * a network that is not allowed, a slot that is already full.
 */
public final class QueueOrder {
    private QueueOrder() { }

    /**
     * Queued work first, then the highest priority, then the one asked for first, then the id.
     *
     * The id is last so the order is the same on every run: two tasks created in the same millisecond used to
     * come back in whatever order the sort happened to leave them, and a queue that reshuffles itself between
     * two pumps is a queue nobody can reason about.
     */
    public static List<Store.Task> order(List<Store.Task> tasks) {
        List<Store.Task> out = new ArrayList<Store.Task>();
        if (tasks == null) return out;
        for (Store.Task t : tasks) if (t != null) out.add(t);
        Collections.sort(out, new Comparator<Store.Task>() {
            public int compare(Store.Task a, Store.Task b) {
                boolean qa = a.state == Store.QUEUED, qb = b.state == Store.QUEUED;
                if (qa != qb) return qa ? -1 : 1;
                if (a.priority != b.priority) return a.priority > b.priority ? -1 : 1;
                if (a.created != b.created) return a.created < b.created ? -1 : 1;
                return a.id.compareTo(b.id);
            }
        });
        return out;
    }
}
