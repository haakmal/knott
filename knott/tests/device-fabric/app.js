import {openAuthoringFixture} from '../device-authoring-fixture.js?v=1.6.0-alpha.4.2';
import {startLocalFabric} from '../../core/local-fabric-shell.js?v=1.6.0-alpha.4.3';
import {version,assets} from './shell-assets.js';
await startLocalFabric({openProject:openAuthoringFixture,version,assets});
