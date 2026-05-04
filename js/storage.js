var HouseStorage = (function () {
  var KEYS = {
    PROPERTIES: 'rental_properties',
    CONDITIONS: 'rental_conditions'
  };

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
  }
  function write(key, data) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { console.error(e); }
  }

  function getNextId(list) {
    var max = 0;
    list.forEach(function (item) { if (item.id > max) max = item.id; });
    return max + 1;
  }

  return {
    getProperties: function () {
      return read(KEYS.PROPERTIES) || [];
    },

    addProperty: function (data) {
      var list = this.getProperties();
      data.id = getNextId(list);
      data.createdAt = new Date().toISOString();
      list.push(data);
      write(KEYS.PROPERTIES, list);
      return data;
    },

    updateProperty: function (id, data) {
      var list = this.getProperties();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          data.id = id;
          data.createdAt = list[i].createdAt;
          list[i] = data;
          write(KEYS.PROPERTIES, list);
          return true;
        }
      }
      return false;
    },

    deleteProperty: function (id) {
      var list = this.getProperties();
      var filtered = list.filter(function (p) { return p.id !== id; });
      if (filtered.length !== list.length) {
        write(KEYS.PROPERTIES, filtered);
        return true;
      }
      return false;
    },

    clearProperties: function () {
      localStorage.removeItem(KEYS.PROPERTIES);
    },

    getConditions: function () {
      return read(KEYS.CONDITIONS) || getDefaultConditions();
    },

    saveConditions: function (conditions) {
      write(KEYS.CONDITIONS, conditions);
    }
  };

  function getDefaultConditions() {
    return {
      hBudgetMin: '',
      hBudgetMax: '',
      hAreaMin: '',
      hAreaMax: '',
      hLocations: [],
      hRoomTypes: [],
      hFloor: '',
      hFacilities: [],
      sDecorations: [],
      sFacilities: [],
      sTransports: [],
      sOrientation: '',
      sFloorPref: '',
      weights: {
        transportation: 30,
        decoration: 20,
        facilities: 25,
        orientation: 10,
        quiet: 10,
        floor: 5
      }
    };
  }
})();
