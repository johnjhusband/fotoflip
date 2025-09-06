// Simple queue implementation for fotoflip
class SimpleQueue {
  constructor(options = {}) {
    this.concurrency = options.concurrency || 1;
    this.tasks = [];
    this.running = 0;
    this.paused = false;
  }

  async add(fn) {
    return new Promise((resolve, reject) => {
      this.tasks.push({ fn, resolve, reject });
      this.process();
    });
  }

  async process() {
    if (this.paused || this.running >= this.concurrency) {
      return;
    }

    const task = this.tasks.shift();
    if (!task) {
      return;
    }

    this.running++;
    
    try {
      const result = await task.fn();
      task.resolve(result);
    } catch (error) {
      task.reject(error);
    } finally {
      this.running--;
      this.process();
    }
  }

  clear() {
    this.tasks = [];
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
    this.process();
  }

  get size() {
    return this.tasks.length;
  }

  get pending() {
    return this.tasks.length;
  }
}

module.exports = SimpleQueue;