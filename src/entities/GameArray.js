class GameArray {
    constructor(name, onChange, initialItems = []) {
    this.name = name;
    this.items = [...initialItems];
    this.onChange = onChange;
  }

    // --- BASIS-Methoden ---
    push(value) {
        const len = this.items.push(value);

        this.onChange({
            type: "push",
            array: this.name,
            value,
            newLength: len
        });

        return len;
    }

    pop() {
        if (this.items.length === 0) return undefined;

        const removed = this.items.pop();

        this.onChange({
            type: "pop",
            array: this.name,
            value: removed,
            newLength: this.items.length
        });

        return removed;
    }

    shift() {
        if (this.items.length === 0) return undefined;

        const removed = this.items.shift();

        this.onChange({
            type: "shift",
            array: this.name,
            value: removed,
            newLength: this.items.length
        });

        return removed;
    }

    unshift(value) {
        const len = this.items.unshift(value);

        this.onChange({
            type: "unshift",
            array: this.name,
            value,
            newLength: len
        });

        return len;
    }

    // --- Zugriff ---
    get(index) {
        return this.items[index];
    }

    set(index, value) {
        this.items[index] = value;

        this.onChange({
            type: "set",
            array: this.name,
            index,
            value
        });
    }

    // --- Für map/filter usw. erlauben ---
    map(fn) {
        const result = this.items.map(fn);

        this.onChange({
            type: "map",
            array: this.name,
            newArray: result
        });

        // WICHTIG:
        // map erstellt eine neue Liste → wir ersetzen items
        this.items = result;

        return this.items;
    }

    filter(fn) {
        const result = this.items.filter(fn);

        this.onChange({
            type: "filter",
            array: this.name,
            newArray: result
        });

        this.items = result;

        return this.items;
    }

    // --- Hilfsfunktionen ---
    length() {
        return this.items.length;
    }

    toArray() {
        return [...this.items];
    }
}

export default GameArray;
