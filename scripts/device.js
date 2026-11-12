(() => {
  const key = 'skylelight_device_id';

  window.Device = {
    getId() {
      let id = localStorage.getItem(key);
      if (!id) {
        id = window.crypto.randomUUID();
        localStorage.setItem(key, id);
      }
      return id;
    }
  };
})();
