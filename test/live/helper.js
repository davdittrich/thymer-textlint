// The helper plugin that hot reload loads. It is pushed into Thymer as text and gives the runner the SDK.
class Plugin extends AppPlugin {
  onLoad() {
    window.proseHelper = { data: this.data, ws: this.getWorkspaceGuid() };
  }

  onUnload() {
    delete window.proseHelper;
  }
}
