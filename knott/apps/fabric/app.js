import {identity} from './identity.js';
import {openProject} from './project.js';
import {startLocalFabric} from '../../core/local-fabric-shell.js?v=1.6.0-alpha.4.3';
import {version,assets} from './shell-assets.js';
document.title=identity.name;document.getElementById('application-name').textContent=identity.name;
await startLocalFabric({openProject,version,assets});
