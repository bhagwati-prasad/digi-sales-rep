export function createStore(initialState) {
    let state = initialState;
    const listeners = new Set();

    const notify = (reason) => {
        for (const listener of listeners) {
            listener(state, reason);
        }
    };

    return {
        getState() {
            return state;
        },

        subscribe(listener) {
            listeners.add(listener);
            listener(state, "init");
            return () => listeners.delete(listener);
        },

        mutate(mutator, reason = "update") {
            mutator(state);
            notify(reason);
        },

        replace(nextState, reason = "replace") {
            state = nextState;
            notify(reason);
        },
    };
}